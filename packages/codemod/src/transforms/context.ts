import {
  type CallExpression,
  type ImportDeclaration,
  Node,
  type SourceFile,
  type Symbol as MorphSymbol,
  SyntaxKind,
  ts,
  type VariableDeclaration,
  VariableDeclarationKind
} from 'ts-morph';

export const TODO = 'TODO(dynotable-orm-codemod): ';

export interface Options {
  /** Module specifiers whose dynamoose names move to `target`. */
  sources: readonly string[];
  target: string;
  /** The module `z` comes from, imported as a namespace; `undefined` for `import {z} from 'zod'`. */
  zod?: string;
}

export interface Todo {
  file: string;
  line: number;
  message: string;
}

interface Edit {
  start: number;
  end: number;
  text: () => string;
  /** The nodes a TODO marker is about. */
  about?: Node[];
}

// dynamoose, or a scoped dynamoose package (`@<scope>/dynamoose`).
const DYNAMOOSE_FILE = /[\\/]node_modules[\\/](@[^\\/]+[\\/])?dynamoose[\\/]/;
/** A deep import of dynamoose types, from dynamoose or a scoped dynamoose package: `dynamoose/dist/Model`. */
export const DYNAMOOSE_DEEP_IMPORT = /^(@[^/]+\/)?dynamoose\/dist\//;
/** dynamoose itself or a scoped dynamoose package (`@<scope>/dynamoose`), as opposed to a module that re-exports it. */
export const DYNAMOOSE_MODULE = /^(@[^/]+\/)?dynamoose$/;

/**
 * The edits for one file, made against its original text, so the type checker stays valid while the
 * transforms run. Edits nest or are disjoint. An edit's text is built when the file is rendered, so it
 * can include an inner node with that node's own edits applied (`text`).
 */
export class Context {
  readonly todos: Todo[] = [];
  /** Value names the file must import from the target module. */
  readonly imports = new Set<string>();
  /** Type names the file must import from the target module. */
  readonly typeImports = new Set<string>();
  /** Value names the file must import from `@aws-sdk/client-dynamodb`. */
  readonly sdk = new Set<string>();
  /** Import bindings the rewrites left unused, by import declaration. */
  readonly drops = new Map<ImportDeclaration, Set<Node>>();
  /** New local names of dynamoose imports that stay next to a target import of the same name. */
  readonly aliases = new Map<Node, string>();
  /** Uses of a dynamoose binding another transform handled: `true` rewritten, `false` marked with a TODO. */
  readonly claimed = new Map<ts.Node, boolean>();
  /** The dynamoose `model(…)` calls this run converts: only their models prove the table of an item. */
  readonly convertedModels = new Set<ts.Node>();
  /** The positions of the comments that go above a field of a converted schema. */
  readonly movedComments = new Set<number>();
  /** The file must import `z` from the Zod module. */
  zod = false;
  private readonly edits: Edit[] = [];
  private readonly consumed = new Set<Edit>();
  private readonly removals = new Set<Edit>();
  /** The nodes of each marker, by its position and comment. */
  private readonly marked = new Map<string, Node[]>();
  private readonly full: string;

  constructor(
    readonly file: SourceFile,
    readonly options: Options
  ) {
    this.full = file.getFullText();
  }

  dropImport(decl: ImportDeclaration, binding: Node): void {
    this.drops.set(decl, (this.drops.get(decl) ?? new Set()).add(binding));
  }

  /** Replaces a node or a range. The name in `{x}` or `export {x}` keeps its key or its export name. */
  replace(at: Node | readonly [number, number], text: string | (() => string)): void {
    const [start, end] = Node.isNode(at) ? [at.getStart(), at.getEnd()] : at;
    const render = typeof text === 'string' ? () => text : text;
    this.edits.push({
      start,
      end,
      text: Node.isNode(at) ? () => keepName(at, render()) : render
    });
  }

  /**
   * Removes a statement with its leading comments. At the file start it also takes the line break after it,
   * which is the next statement's leading trivia: removals that overlap or touch so become one.
   */
  remove(statement: Node): void {
    let start =
      statement.getFullStart() === 0 ? statement.getStart(true) : statement.getFullStart();
    let end = statement.getEnd();
    // A range ends with a line break only once it took the one after it.
    for (let hasGrown = true; hasGrown;) {
      hasGrown = false;
      if (start === 0 && this.full[end] === '\n' && this.full[end - 1] !== '\n') {
        end++;
        hasGrown = true;
      }
      for (const e of this.removals) {
        if (e.start < end && start < e.end) {
          start = Math.min(start, e.start);
          end = Math.max(end, e.end);
          this.removals.delete(e);
          this.edits.splice(this.edits.indexOf(e), 1);
          hasGrown = true;
        }
      }
    }
    const edit: Edit = {start, end, text: () => ''};
    this.removals.add(edit);
    this.edits.push(edit);
  }

  /** The text of a node or a range with the edits inside it applied. Each edit is rendered once. */
  text(at: Node | readonly [number, number]): string {
    const [start, end] = Node.isNode(at) ? [at.getStart(), at.getEnd()] : at;
    return this.slice(start, end);
  }

  private slice(start: number, end: number): string {
    // Insertions before replacements at the same position; an outer replacement before the ones it contains.
    const inner = this.edits
      .filter((e) => !this.consumed.has(e) && start <= e.start && e.end <= end)
      .sort(
        (a, b) =>
          a.start - b.start ||
          Number(b.end === b.start) - Number(a.end === a.start) ||
          b.end - a.end
      );
    let out = '';
    let pos = start;
    for (const e of inner) {
      // An edit inside a replacement that did not render it (a removed statement) is dropped with it.
      if (this.consumed.has(e) || (e.start < pos && e.end <= pos)) continue;
      if (e.start < pos)
        throw new Error(`overlapping edits in ${this.file.getFilePath()} at ${e.start}`);
      out += this.full.slice(pos, e.start);
      this.consumed.add(e);
      out += e.text();
      pos = e.end;
    }
    return out + this.full.slice(pos, end);
  }

  /**
   * The markers above the statement of `node` that are only about nodes in it, for a rewrite that moves `node` and
   * removes the statement.
   */
  markers(node: Node): string {
    const outside = this.edits.filter(
      (e) =>
        !this.consumed.has(e) &&
        e.start < node.getStart() &&
        e.about !== undefined &&
        e.about.every((n) => node.containsRange(n.getPos(), n.getEnd()))
    );
    for (const e of outside) this.consumed.add(e);
    return outside.map((e) => e.text()).join('');
  }

  render(): string {
    this.consumed.clear();
    return this.slice(0, this.full.length);
  }

  /**
   * Records a TODO and marks the enclosing statement with it once. A parameter or a type of an object literal's
   * method marks the method. A marker above a statement or method further out, or above a property of
   * `extend({...})`, counts too: a rewrite can move one there, and a second run must add nothing. So does one on a
   * line above the parameter or the schema attribute, which moves with it.
   */
  todo(node: Node, text: string): void {
    // A message can quote multi-line source; the line comment must stay one line.
    const message = text.replace(/\s+/g, ' ');
    const around = [node, ...node.getAncestors()];
    const target = around.find(isMarkable) ?? node;
    this.todos.push({file: this.file.getFilePath(), line: node.getStartLineNumber(), message});
    const comment = `// ${TODO}${message}`;
    const start = target.getStart();
    const key = `${start}\0${comment}`;
    const about = this.marked.get(key);
    if (about) {
      about.push(node);
      return;
    }
    const isMarked = around.some(
      (n) =>
        this.commentsAbove(n).some(
          (r) =>
            this.full.slice(r.pos, r.end) === comment &&
            (isMarkable(n) || isExtendProperty(n) || this.movedComments.has(r.pos))
        ) ||
        // Not a comment on the line of the parameter before: it goes with a `this` parameter.
        ((Node.isParameterDeclaration(n) || isZodField(n)) &&
          n.getLeadingCommentRanges().some((r) => r.getText() === comment))
    );
    if (isMarked) return;
    const nodes = [node];
    this.marked.set(key, nodes);
    const marker = `${comment}\n${this.indentAt(start)}`;
    this.edits.push({start, end: start, text: () => marker, about: nodes});
  }

  private commentsAbove(node: Node): ts.CommentRange[] {
    // A marker on the line of the token before (a loop body without braces) is that token's trailing comment.
    const pos = node.getFullStart();
    return [
      ...(ts.getTrailingCommentRanges(this.full, pos) ?? []),
      ...(ts.getLeadingCommentRanges(this.full, pos) ?? [])
    ];
  }

  /** The whitespace before `pos` on its line. */
  indentAt(pos: number): string {
    return /^[ \t]*/.exec(this.full.slice(this.full.lastIndexOf('\n', pos - 1) + 1))![0];
  }
}

/** A statement, or a method of an object literal: what a TODO marker goes above. */
const isMarkable = (node: Node): boolean =>
  Node.isStatement(node) ||
  (Node.isMethodDeclaration(node) && Node.isObjectLiteralExpression(node.getParent()));

/** A property of the methods in `M.extend({...})`, other than a method. */
function isExtendProperty(node: Node): boolean {
  if (!Node.isPropertyAssignment(node) && !Node.isShorthandPropertyAssignment(node)) return false;
  const call = node.getParent().getParent();
  const callee = Node.isCallExpression(call) ? call.getExpression() : undefined;
  return Node.isPropertyAccessExpression(callee) && callee.getName() === 'extend';
}

/** A field of `z.object({...})` or `z.looseObject({...})`, where the comment of a schema attribute goes. */
function isZodField(node: Node): boolean {
  if (!Node.isPropertyAssignment(node)) return false;
  const call = node.getParent().getParent();
  const callee = Node.isCallExpression(call) ? call.getExpression() : undefined;
  return Node.isPropertyAccessExpression(callee) && /^(looseO|o)bject$/.test(callee.getName());
}

/**
 * The symbol an identifier refers to. In `{x}` and `export {x}` that is the variable or the import, not the key or
 * the export.
 */
export function referredSymbol(id: Node): MorphSymbol | undefined {
  const parent = id.getParent();
  if (Node.isShorthandPropertyAssignment(parent) && parent.getNameNode() === id)
    return parent.getValueSymbol();
  if (isExportedName(id))
    return id.getParentIfKindOrThrow(SyntaxKind.ExportSpecifier).getLocalTargetSymbol();
  return id.getSymbol();
}

/** The `x` of `export {x}` or `export {x as y}`. */
export function isExportedName(id: Node): boolean {
  const parent = id.getParent();
  return (
    Node.isExportSpecifier(parent) &&
    parent.getNameNode() === id &&
    !parent.getExportDeclaration().hasModuleSpecifier()
  );
}

/** `text` in place of the name `node`, with the key or the export name the shorthand form gave. */
function keepName(node: Node, text: string): string {
  const parent = node.getParent();
  const name = node.getText();
  if (text === name) return text;
  if (Node.isShorthandPropertyAssignment(parent) && parent.getNameNode() === node)
    return `${name}: ${text}`;
  return isExportedName(node) &&
    !node.getParentIfKindOrThrow(SyntaxKind.ExportSpecifier).getAliasNode()
    ? `${text} as ${name}`
    : text;
}

const isDynamooseFile = (path: string): boolean => DYNAMOOSE_FILE.test(path);

/** A module that exports dynamoose: a `--source`, `dynamoose` or a scoped dynamoose package. */
export const isSourceModule = (ctx: Context, module: string): boolean =>
  ctx.options.sources.includes(module) || DYNAMOOSE_MODULE.test(module);

/** True when the symbol is declared by a dynamoose package. */
export const fromDynamoose = (symbol: {getDeclarations(): Node[]} | undefined): boolean =>
  !!symbol &&
  symbol.getDeclarations().some((d) => isDynamooseFile(d.getSourceFile().getFilePath()));

/** True when the call reaches a dynamoose overload's `callback` parameter. */
export function passesCallback(call: CallExpression): boolean {
  const signature = call.getProject().getTypeChecker().getResolvedSignature(call);
  const at = signature?.getParameters().findIndex((p) => p.getName() === 'callback') ?? -1;
  return at >= 0 && at < call.getArguments().length;
}

/** A dynamoose or dynotable-orm model, by its type. */
export function isModel(node: Node): boolean {
  const type = node.getType();
  if (type.isAny()) return false;
  const has = (n: string) => type.getProperty(n) !== undefined;
  return has('get') && has('query') && has('scan') && (has('createTableInput') || has('table'));
}

/** A model reference that can be repeated without evaluating anything twice. */
export const isPlainReference = (node: Node): boolean =>
  Node.isIdentifier(node) ||
  (Node.isPropertyAccessExpression(node) && isPlainReference(node.getExpression()));

/**
 * A model reference whose value cannot change and that names the same binding at `at`: an identifier bound by a
 * const, or an import or a namespace import's member whose export is a const. A let, a var, a parameter, an
 * exported let or an object's property can hold another model by then.
 */
export function isStableReference(node: Node, at: Node): boolean {
  if (Node.isPropertyAccessExpression(node)) {
    const root = node.getExpression();
    const [decl, ...more] = root.getSymbol()?.getDeclarations() ?? [];
    if (!Node.isIdentifier(root) || more.length > 0 || !Node.isNamespaceImport(decl)) return false;
    return sameBindingAt(root, at) && isStableExport(node.getNameNode().getSymbol());
  }
  if (!Node.isIdentifier(node)) return false;
  const symbol = node.getSymbol();
  const decls = symbol?.getDeclarations() ?? [];
  if (decls.length === 0 || !sameBindingAt(node, at)) return false;
  if (decls.every(isConstBinding)) return true;
  const [decl, ...more] = decls;
  if (more.length > 0) return false;
  if (Node.isNamespaceImport(decl)) return true;
  return (Node.isImportSpecifier(decl) || Node.isImportClause(decl)) && isStableExport(symbol);
}

// An import names the exporting module's binding, which that module may still reassign: the export must be a const.
function isStableExport(symbol: MorphSymbol | undefined): boolean {
  const target = symbol?.isAlias() ? symbol.getAliasedSymbol() : symbol;
  const decls = target?.getDeclarations() ?? [];
  return (
    decls.length > 0 &&
    decls.every(
      (d) => isConstBinding(d) || Node.isFunctionDeclaration(d) || Node.isClassDeclaration(d)
    )
  );
}

const isConstBinding = (d: Node): boolean => {
  const variable = Node.isBindingElement(d)
    ? d.getFirstAncestorByKind(SyntaxKind.VariableDeclaration)
    : d;
  return Node.isVariableDeclaration(variable) && isConstDeclaration(variable);
};

/** The name of `id` resolves at `at` to the binding it resolves to where it is written: no other one shadows it. */
function sameBindingAt(id: Node, at: Node): boolean {
  const checker = id.getProject().getTypeChecker().compilerObject;
  const own = (s: ts.Symbol | undefined) => s && checker.getExportSymbolOfSymbol(s);
  const name = id.getText();
  const there = at
    .getSymbolsInScope(ts.SymbolFlags.Value | ts.SymbolFlags.Alias)
    .find((s) => s.getName() === name);
  return !!there && own(there.compilerSymbol) === own(id.getSymbol()?.compilerSymbol);
}

/** Parentheses, casts and non-null assertions, which keep the value. */
export function strip(node: Node): Node {
  while (
    Node.isParenthesizedExpression(node) ||
    Node.isNonNullExpression(node) ||
    Node.isAsExpression(node) ||
    Node.isTypeAssertion(node) ||
    Node.isSatisfiesExpression(node)
  )
    node = node.getExpression();
  return node;
}

/** Parentheses, casts, non-null assertions and `await`. */
export function unwrap(node: Node): Node {
  for (node = strip(node); Node.isAwaitExpression(node); node = strip(node.getExpression()));
  return node;
}

export const isConstDeclaration = (v: VariableDeclaration): boolean => {
  const list = v.getParentOrThrow();
  // A catch clause's variable has no declaration list.
  return (
    Node.isVariableDeclarationList(list) &&
    list.getDeclarationKind() === VariableDeclarationKind.Const
  );
};

/** dynamoose members that dynotable-orm keeps, on models, transactions, conditions, queries and their results. */
export const KEPT = new Set([
  'name',
  'get',
  'create',
  'update',
  'delete',
  'query',
  'scan',
  'batchGet',
  'batchPut',
  'batchDelete',
  'transaction',
  'condition',
  'prototype',
  'all',
  'and',
  'attribute',
  'attributes',
  'beginsWith',
  'between',
  'consistent',
  'contains',
  'count',
  'eq',
  'exec',
  'exists',
  'filter',
  'ge',
  'group',
  'gt',
  'in',
  'le',
  'limit',
  'lt',
  'ne',
  'not',
  'or',
  'parallel',
  'parenthesis',
  'sort',
  'startAt',
  'using',
  'where',
  'lastKey',
  'queriedCount',
  'timesQueried',
  'scannedCount',
  'timesScanned',
  'unprocessedKeys',
  'unprocessedItems',
  // A transaction entry is the raw TransactWriteItem in both.
  'Put',
  'Update',
  'Delete',
  'ConditionCheck'
]);
