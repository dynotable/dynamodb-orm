// Item provenance: which model's table an item of the code being migrated comes from.
import {
  type BinaryExpression,
  type BindingElement,
  type NewExpression,
  Node,
  type SourceFile,
  SyntaxKind,
  ts,
  type VariableDeclaration,
  VariableDeclarationKind
} from 'ts-morph';
import {
  type Context,
  isConstDeclaration,
  isModel,
  isPlainReference,
  isStableReference,
  KEPT,
  strip,
  unwrap
} from './context.js';

/** Calls whose result holds items that were read, so a `save()` on them keeps `createdAt`. */
const READS = new Set(['get', 'query', 'scan', 'batchGet']);
// A model's own read helper wrapping get: `findGet`, `strictGet`.
const isRead = (name: string) => READS.has(name) || /^[a-z]\w*Get$/.test(name);
/** The items `assignedModel` proves the model of, as the TODO messages name them. */
export const PROVEN =
  'an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file';

/** The model whose table an item comes from, for a rewrite that names it. `undefined`: nothing proves one. */
export function provenTable(ctx: Context, item: Node): {model: Node} | undefined {
  const model = assignedModel(ctx, item);
  return model && {model};
}

/** True when a value looks like a dynamoose item, by a best guess at what made or read it. It names no table. */
export const isItem = (node: Node): boolean => originOf(node) !== undefined;

/**
 * The model an item proves it belongs to, for a rewrite that names that model: `new M(…)`, an item read by `M.get`
 * or taken from a list read, or for a variable, the one model (the same binding) of every value it can hold: what
 * its declaration binds, and each plain `x = …` in its own function. Any other write (destructuring, a loop head,
 * a compound assignment, a write in another function) and a helper's read prove nothing: a wrong guess writes to
 * another table.
 */
function assignedModel(ctx: Context, node: Node): Node | undefined {
  const n = unwrap(node);
  if (!Node.isIdentifier(n)) return modelOf(ctx, n, {isList: false});
  const symbol = n.getSymbol();
  const decl = symbol?.getValueDeclaration();
  if (!symbol || (!Node.isVariableDeclaration(decl) && !Node.isBindingElement(decl)))
    return undefined;
  const bound = getBoundModels(ctx, decl);
  if (!bound) return undefined;
  const {models, scope} = bound;
  for (const id of n.getSourceFile().getDescendantsOfKind(SyntaxKind.Identifier)) {
    if (id === decl.getNameNode() || getValueSymbol(id) !== symbol.compilerSymbol) continue;
    const write = findWrite(id);
    if (write === undefined) continue;
    if (write === false || functionOf(write) !== functionOf(decl)) return undefined;
    models.push(modelOf(ctx, write.getRight(), {isList: false}));
  }
  const [first] = models;
  if (!first || models.some((m) => !m || !isSameModel(m, first))) return undefined;
  return isProvenModel(ctx, first, scope) ? first : undefined;
}

/**
 * The models of the items a variable holds where it is declared, and the scope it lives in: its initializer, an
 * element of the list a `for…of` reads, or an element `[x]` of the list an array pattern reads, with its default.
 * `undefined` for a parameter, a `for…in` key, an object pattern, a nested pattern and a rest element: what they
 * hold is a field or a part of an item, not an item of the model that read it.
 */
function getBoundModels(
  ctx: Context,
  decl: VariableDeclaration | BindingElement
): {models: (Node | undefined)[]; scope: Node} | undefined {
  if (Node.isBindingElement(decl)) {
    const pattern = decl.getParentOrThrow();
    const variable = pattern.getParent();
    const list = Node.isVariableDeclaration(variable) ? variable.getInitializer() : undefined;
    if (
      !Node.isArrayBindingPattern(pattern) ||
      !Node.isVariableDeclaration(variable) ||
      !list ||
      decl.getDotDotDotToken() ||
      !Node.isIdentifier(decl.getNameNode())
    )
      return undefined;
    const fallback = decl.getInitializer();
    const models = [modelOf(ctx, list, {isList: true})];
    if (fallback) models.push(modelOf(ctx, fallback, {isList: false}));
    return {models, scope: scopeOfBinding(variable)};
  }
  const head = decl.getParentOrThrow().getParent();
  if (Node.isForInStatement(head)) return undefined;
  const scope = scopeOfBinding(decl);
  if (Node.isForOfStatement(head))
    return {models: [modelOf(ctx, head.getExpression(), {isList: true})], scope};
  const init = decl.getInitializer();
  return {models: init ? [modelOf(ctx, init, {isList: false})] : [], scope};
}

/**
 * Where a variable lives: its block, the loop for a loop head's variable, the function for a `var`, the catch
 * clause for its variable.
 */
function scopeOfBinding(decl: VariableDeclaration): Node {
  const list = decl.getParentOrThrow();
  if (!Node.isVariableDeclarationList(list)) return list;
  if (list.getDeclarationKind() === VariableDeclarationKind.Var)
    return functionOf(decl) ?? decl.getSourceFile();
  const holder = list.getParentOrThrow();
  return Node.isVariableStatement(holder) ? holder.getParentOrThrow() : holder;
}

/**
 * The model whose table a value comes from: `new M(…)`, or a read `provenRead` gives, an item or a list as asked,
 * with M a model `isProvenModel` accepts.
 */
function modelOf(ctx: Context, value: Node, {isList}: {isList: boolean}): Node | undefined {
  const n = unwrap(value);
  const origin = Node.isNewExpression(n) ? newOrigin(n) : provenRead(n);
  return origin && !!origin.isList === isList && isProvenModel(ctx, origin.model)
    ? origin.model
    : undefined;
}

/**
 * The model a value was read from: an item of `M.get(…)`, a list of `M.batchGet(…)` or of `M.query(…)` or
 * `M.scan(…)` then query members and `exec()`, and `[<number>]` of a list. A member of an item or of a list is
 * its data, not an item of the model.
 */
function provenRead(node: Node): Origin | undefined {
  const n = unwrap(node);
  if (Node.isElementAccessExpression(n)) {
    const list = provenRead(n.getExpression());
    return list?.isList && Node.isNumericLiteral(n.getArgumentExpression())
      ? {...list, isList: false}
      : undefined;
  }
  if (Node.isConditionalExpression(n)) return either(n.getWhenTrue(), n.getWhenFalse(), provenRead);
  if (Node.isBinaryExpression(n)) {
    const op = n.getOperatorToken().getText();
    if (op === '&&') return provenRead(n.getRight());
    return op === '??' || op === '||' ? either(n.getLeft(), n.getRight(), provenRead) : undefined;
  }
  const callee = Node.isCallExpression(n) ? n.getExpression() : undefined;
  if (!Node.isPropertyAccessExpression(callee)) return undefined;
  const name = callee.getName();
  if (name === 'exec') {
    const model = queryModel(callee.getExpression());
    return model && {model, read: true, isList: true};
  }
  const model = callee.getExpression();
  return (name === 'get' || name === 'batchGet') && isModel(model)
    ? {model, read: true, isList: name === 'batchGet'}
    : undefined;
}

/** The model of a query or a scan before its `exec()`: `M.query(…)` or `M.scan(…)`, then only query members. */
function queryModel(node: Node): Node | undefined {
  for (let n = strip(node); Node.isCallExpression(n);) {
    const callee = n.getExpression();
    if (!Node.isPropertyAccessExpression(callee)) return undefined;
    const name = callee.getName();
    if (name === 'query' || name === 'scan')
      return isModel(callee.getExpression()) ? callee.getExpression() : undefined;
    if (!KEPT.has(name) || name === 'exec') return undefined;
    n = strip(callee.getExpression());
  }
  return undefined;
}

/**
 * A model reference that is one model, whose reads come from its own table, while `scope` runs: an import or a
 * namespace import's member of a const export, or a const named by an identifier and set to such a model or to a
 * dynamoose `model(…)` call this run converts (`ctx.convertedModels`): one that stays is still a dynamoose model,
 * with no `withDefaults` and a `delete` that takes a key. The const's block holds `scope`, so no loop binds it anew
 * while an item lives. A loop variable, a parameter, a destructured binding, a let and any other value (a factory's
 * result, `Object.assign(…)`, `models[i]`, `a.b`) can hold another model, or one whose reads come from another
 * table. So can a binding this file changes (`getChangedModels`). What another file does to an import is not
 * checked.
 */
export function isProvenModel(ctx: Context, model: Node, scope: Node = model): boolean {
  const seen = new Set<Node>();
  const changed = getChangedModels(model.getSourceFile());
  for (let ref = model, at = scope; ; at = ref) {
    if (!isModel(ref) || !isStableReference(ref, ref)) return false;
    const bound = getModelDeclaration(ref);
    if (!bound || changed.has(bound.compilerNode)) return false;
    if (!Node.isIdentifier(ref)) return true;
    const decl = ref.getSymbol()?.getDeclarations()[0];
    if (!Node.isVariableDeclaration(decl)) return !Node.isBindingElement(decl);
    const init = decl.getInitializer();
    // Two consts can name each other when both are typed.
    if (seen.has(decl) || !init || !scopeOfBinding(decl).containsRange(at.getPos(), at.getEnd()))
      return false;
    seen.add(decl);
    const value = strip(init);
    if (!Node.isIdentifier(value)) return ctx.convertedModels.has(value.compilerNode);
    ref = value;
  }
}

/** Calls that change the members or the prototype of their first argument. */
const OBJECT_CHANGES = new Set(['assign', 'defineProperty', 'defineProperties', 'setPrototypeOf']);
const changedModels = new WeakMap<ts.SourceFile, Set<ts.Node>>();

/**
 * The bindings a file changes, by declaration, so that a model's reads can come from another table: the target of a
 * member write (`M.get = …`, `M['get'] ??= …`, `delete M.get`) or the first argument of `Object.assign`,
 * `defineProperty`, `defineProperties` or `setPrototypeOf`, and each binding a variable alias of a changed one names
 * (`const A = M; A.get = …` changes `M` too).
 */
function getChangedModels(file: SourceFile): Set<ts.Node> {
  const cached = changedModels.get(file.compilerNode);
  if (cached) return cached;
  const pending: Node[] = [];
  for (const access of [
    ...file.getDescendantsOfKind(SyntaxKind.PropertyAccessExpression),
    ...file.getDescendantsOfKind(SyntaxKind.ElementAccessExpression)
  ]) {
    if (findWrite(access) !== undefined) pending.push(strip(access.getExpression()));
  }
  for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const callee = call.getExpression();
    const [first] = call.getArguments();
    if (
      first &&
      Node.isPropertyAccessExpression(callee) &&
      callee.getExpression().getText() === 'Object' &&
      OBJECT_CHANGES.has(callee.getName())
    )
      pending.push(strip(first));
  }
  const changed = new Set<ts.Node>();
  for (let ref = pending.pop(); ref; ref = pending.pop()) {
    const decl = getModelDeclaration(ref);
    if (!decl || changed.has(decl.compilerNode)) continue;
    changed.add(decl.compilerNode);
    const init = Node.isVariableDeclaration(decl) ? decl.getInitializer() : undefined;
    if (init) pending.push(strip(init));
  }
  changedModels.set(file.compilerNode, changed);
  return changed;
}

/** The declaration a model reference (`M` or `ns.M`) names, through imports and re-exports. */
function getModelDeclaration(ref: Node): Node | undefined {
  const name = Node.isPropertyAccessExpression(ref) ? ref.getNameNode() : ref;
  const symbol = Node.isIdentifier(name) ? name.getSymbol() : undefined;
  return (symbol?.isAlias() ? symbol.getAliasedSymbol() : symbol)?.getDeclarations()[0];
}

/** The symbol an identifier refers to as a value: a shorthand property (`{x}`) refers to the variable, not the key. */
function getValueSymbol(id: Node): ts.Symbol | undefined {
  const parent = id.getParent();
  const checker = id.getProject().getTypeChecker();
  return Node.isShorthandPropertyAssignment(parent) && parent.getNameNode() === id
    ? checker.getShorthandAssignmentValueSymbol(parent)?.compilerSymbol
    : id.getSymbol()?.compilerSymbol;
}

/**
 * How `id` is written: the plain `id = …` assignment, `false` for any other write (a destructuring target, a loop
 * head, a compound assignment, `++`, `delete`, another declaration), `undefined` for a read.
 */
function findWrite(id: Node): BinaryExpression | false | undefined {
  let isNested = false;
  for (let n = id, parent = n.getParent(); parent; n = parent, parent = n.getParent()) {
    if (
      Node.isParenthesizedExpression(parent) ||
      Node.isNonNullExpression(parent) ||
      Node.isAsExpression(parent) ||
      Node.isSatisfiesExpression(parent) ||
      Node.isTypeAssertion(parent)
    )
      continue;
    // An element of a literal is a target only when the literal is.
    if (
      Node.isArrayLiteralExpression(parent) ||
      Node.isObjectLiteralExpression(parent) ||
      Node.isSpreadElement(parent) ||
      Node.isSpreadAssignment(parent) ||
      Node.isShorthandPropertyAssignment(parent) ||
      (Node.isPropertyAssignment(parent) && parent.getInitializer() === n)
    ) {
      isNested = true;
      continue;
    }
    if (Node.isBinaryExpression(parent) && parent.getLeft() === n) {
      const op = parent.getOperatorToken().getKind();
      if (op < SyntaxKind.FirstAssignment || op > SyntaxKind.LastAssignment) return undefined;
      // `[x = d] = …` and `{k: x = d} = …`: a default of a destructuring target.
      const isInLiteral = (p: Node | undefined) =>
        Node.isArrayLiteralExpression(p) || Node.isPropertyAssignment(p);
      return op === SyntaxKind.EqualsToken &&
        n === id &&
        !isNested &&
        !isInLiteral(parent.getParent())
        ? parent
        : false;
    }
    if (
      (Node.isForOfStatement(parent) || Node.isForInStatement(parent)) &&
      parent.getInitializer() === n
    )
      return false;
    if (
      (Node.isPrefixUnaryExpression(parent) || Node.isPostfixUnaryExpression(parent)) &&
      (parent.getOperatorToken() === SyntaxKind.PlusPlusToken ||
        parent.getOperatorToken() === SyntaxKind.MinusMinusToken)
    )
      return false;
    if (
      (Node.isVariableDeclaration(parent) || Node.isBindingElement(parent)) &&
      parent.getNameNode() === n
    )
      return false;
    if (Node.isDeleteExpression(parent)) return false;
    return undefined;
  }
  return undefined;
}

/**
 * Two model references name the same binding: the same symbol, and for `a.M`, the same `a` too. Equal text is no
 * proof: an inner `const M` can shadow an outer one.
 */
function isSameModel(a: Node, b: Node): boolean {
  if (Node.isPropertyAccessExpression(a) || Node.isPropertyAccessExpression(b)) {
    return (
      Node.isPropertyAccessExpression(a) &&
      Node.isPropertyAccessExpression(b) &&
      isSameModel(a.getNameNode(), b.getNameNode()) &&
      isSameModel(a.getExpression(), b.getExpression())
    );
  }
  const symbol = a.getSymbol();
  return symbol !== undefined && symbol === b.getSymbol();
}

interface Origin {
  model: Node;
  read: boolean;
  /** A list of items, which `provenRead` tells from an item. */
  isList?: boolean;
}

/**
 * The model `x.save()` writes to, only where nothing else can reach `x`: `new M(…)`, or a const of the same
 * function set to `new M(…)` or `await M.get(…)`, without destructuring. Every other item
 * gets a TODO: tracing an item through destructuring, branches, loops and callbacks kept finding items of
 * another model, and a wrong guess writes to the wrong table.
 */
export function saveOrigin(item: Node, call: Node): Origin | undefined {
  if (Node.isNewExpression(item)) return newOrigin(item);
  if (!Node.isIdentifier(item)) return undefined;
  const decl = item.getSymbol()?.getValueDeclaration();
  if (
    !Node.isVariableDeclaration(decl) ||
    !isConstDeclaration(decl) ||
    !Node.isIdentifier(decl.getNameNode()) ||
    functionOf(decl) !== functionOf(call)
  )
    return undefined;
  const init = decl.getInitializer();
  const value = init && strip(init);
  if (Node.isNewExpression(value)) return newOrigin(value);
  if (!Node.isAwaitExpression(value)) return undefined;
  const read = strip(value.getExpression());
  const callee = Node.isCallExpression(read) ? read.getExpression() : undefined;
  if (!Node.isPropertyAccessExpression(callee)) return undefined;
  const model = callee.getExpression();
  // A helper (`safeGet`, a method) typed as the model's item may still read another table.
  return callee.getName() === 'get' && isModel(model) && isPlainReference(model)
    ? {model, read: true}
    : undefined;
}

function newOrigin(node: NewExpression): Origin | undefined {
  const model = node.getExpression();
  return isModel(model) && isPlainReference(model) && node.getArguments().length <= 1
    ? {model, read: false}
    : undefined;
}

/** The nearest enclosing function, arrow functions included; `undefined` at module level. */
const functionOf = (node: Node) =>
  node.getFirstAncestor(
    (a) =>
      Node.isFunctionLikeDeclaration(a) || Node.isFunctionExpression(a) || Node.isArrowFunction(a)
  );

/**
 * A best guess at the model that made or read a value, to tell that the value is a dynamoose item. It never picks
 * the table `save()` writes to: `saveOrigin` does.
 */
function originOf(node: Node): Origin | undefined {
  if (Node.isNewExpression(node)) return newOrigin(node);
  if (Node.isIdentifier(node)) {
    const decl = node.getSymbol()?.getValueDeclaration();
    const variable = Node.isBindingElement(decl)
      ? decl.getFirstAncestorByKind(SyntaxKind.VariableDeclaration)
      : decl;
    if (!Node.isVariableDeclaration(variable) || !isConstDeclaration(variable)) return undefined;
    const forOf = variable.getParent()?.getParent();
    if (Node.isForOfStatement(forOf)) return readOrigin(forOf.getExpression());
    const init = variable.getInitializer();
    if (!init) return undefined;
    return decl === variable ? originOf(unwrap(init)) : readOrigin(init);
  }
  return readOrigin(node);
}

/**
 * The model of a call chain whose read `isRead` accepts (`get`/`query`/`scan`/`batchGet`/`<x>Get`),
 * read through dynamoose's query members (`eq()`, `exec()`, `all()`…) and indexing. Any other member, such as
 * `then()`, may return another value.
 */
function readOrigin(node: Node): Origin | undefined {
  for (let n: Node | undefined = unwrap(node); n;) {
    if (Node.isPropertyAccessExpression(n)) {
      const receiver = n.getExpression();
      if (isRead(n.getName()) && isModel(receiver))
        return isPlainReference(receiver) ? {model: receiver, read: true} : undefined;
      if (!KEPT.has(n.getName())) return undefined;
      n = unwrap(receiver);
    } else if (Node.isCallExpression(n) || Node.isElementAccessExpression(n)) {
      n = unwrap(n.getExpression());
    } else if (Node.isConditionalExpression(n)) {
      // `cond ? await M.get(k) : undefined`
      return either(n.getWhenTrue(), n.getWhenFalse(), readOrigin);
    } else if (Node.isBinaryExpression(n) && n.getOperatorToken().getText() === '&&') {
      // `cond && (await M.get(k))`: the left side is the guard, the item comes from the right.
      return readOrigin(n.getRight());
    } else if (
      Node.isBinaryExpression(n) &&
      ['??', '||'].includes(n.getOperatorToken().getText())
    ) {
      // `(await M.get(a)) ?? (await M.get(b))`
      return either(n.getLeft(), n.getRight(), readOrigin);
    } else return undefined;
  }
  return undefined;
}

/**
 * The origin of a value that comes from one of two expressions: both reads of the same model, or one read and
 * `undefined` or `null`. A read of another model, or any other value, has no origin: `save()` would write it to
 * the wrong table.
 */
function either(a: Node, b: Node, read: (node: Node) => Origin | undefined): Origin | undefined {
  const [x, y] = [a, b].map((n) => (isNothing(unwrap(n)) ? null : read(n)));
  if (x === undefined || y === undefined) return undefined;
  if (x && y) return isSameModel(x.model, y.model) && x.isList === y.isList ? x : undefined;
  return x ?? y ?? undefined;
}

/** `null`, `void x` or the global `undefined`: a local binding named `undefined` can hold an item. */
const isNothing = (n: Node) =>
  n.getKind() === SyntaxKind.NullKeyword ||
  (Node.isIdentifier(n) &&
    n.getText() === 'undefined' &&
    !n.getSymbol()?.getDeclarations().length) ||
  Node.isVoidExpression(n);
