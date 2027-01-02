# Changelog

All notable changes to `dynotable-orm` and `dynotable-orm-codemod` are recorded here.

## dynotable-orm 0.4.2

- A Date for a timestamp whose field is a number is stored in milliseconds in `startAt()` and in a `rawKey` key too.
  Before, it was stored by `defaultDateStorage`, so with `'seconds'` or `'iso'` the key was wrong.
- A path below such a timestamp (`createdAt.x`) is not an attribute of the model, as below a Date timestamp. A condition
  on it throws an `ExpressionError`. A `$SET` of `createdAt.x` is dropped, and an update with nothing left throws (D8).
  Before, the path was sent. A `$SET` of `updatedAt.x` is ignored, as before.
- `exec()` sends a start key in DynamoDB's own form and the values of a raw filter as they were at the call. Before, a
  client that read the request late could send a later change to those objects.
- The message of an `UnprocessedError` names the table the requests used. Before, a `setDefaults()` during the call
  could change the name.
- `create()`, `update()`, `batchPut()`, `transaction.create()` and `transaction()` use the table name and the client of
  the time of the call, as every other call does. Before, a `setDefaults()` or a `setClient()` right after the call,
  while the item was validated, could send the write to another table or client.
- `exec()` with `all()` reads a later page of more than about 126,000 items. Before, it overflowed the stack.

## dynotable-orm-codemod 0.1.9

- The comments in a schema that converts stay. Before, they were lost, with no TODO. A comment above an attribute or at
  the end of its line stays with its field, and one inside the attribute goes above the field. The comments of the
  schema settings go with the options.
- A TODO comment above an attribute moves with it, so a run does not add the same one above the schema.

## dynotable-orm-codemod 0.1.8

- A file with CRLF line endings keeps them. Before, the codemod wrote it with LF, so git could show every line as
  changed. It could also leave a blank first line, and spaces on the blank lines of a moved method. A file with both
  endings gets the more frequent one.
- The comments between the parameters of a method that moves into `.extend({...})` stay. Before, they were lost, with
  no TODO. A parameter list on more than one line stays on more than one line. The comments of a `this` parameter go
  with it.
- A run adds no TODO comment when the same one is already on a line above the parameter it is about.

## dynotable-orm-codemod 0.1.7

- The codemod sees a use in the short forms `{x}` and `export {x}`. Before, it could delete or rename an import that
  such a form still used, with no TODO, so the converted file did not compile. The same applies to a model and a schema
  of the file. The key or the export name stays: `{C}` becomes `{C: Condition}`.
- `export {transaction as tx}` exports dynotable-orm's `transaction`. Before, it became invalid code.
- When some `model(...)` calls of a file convert and others do not, the dynamoose import that stays gets another name:
  `model as dynamooseModel`. Before, the file had two imports named `model`.
- The model's name stays in a parameter's default. Before, it became `this`, which TypeScript refuses there.

## dynotable-orm-codemod 0.1.6

- The TODO comment of a method that is a function imported from dynamoose moves with it into `.extend({...})`. Before,
  the comment was lost, and only the run's list named it.
- A second run adds no TODO comment to a moved method whose parameter and body need the same one.

## dynotable-orm 0.4.1

- An abort during the `all(delay)` wait or the backoff of a batch call rejects the call itself. Before, the SDK
  rejected the next request, after it got credentials: a slow refresh delayed the rejection, and a failed refresh
  gave its own error. The error is an `AbortError` with the message "Request aborted" and the signal's reason as
  `cause`.
- `pages()` copies a start key in DynamoDB's own form (`{id: {S: 'x'}}`) at the call. Before, a later change to that
  object changed the first request.

## dynotable-orm-codemod 0.1.5

- A method that moves into `.extend({...})` keeps the value of its multi-line strings. Before, the codemod also
  indented the lines inside a template literal or a string with a line continuation, with no TODO. If you ran an
  older version, check the multi-line strings in the methods it moved.
- A TODO comment moves with its method. Before, the comment was lost when it was about a one-line arrow function or
  a parameter, and only the run's list named it.
- A TODO about a parameter or a type of an object literal's method goes above that method.
- A run adds no TODO comment when the same one is already above the method or the statement around it.

## 0.4.0

### dynotable-orm

- **Breaking:** `batchGet`, `batchPut` and `batchDelete` throw an `UnprocessedError` when DynamoDB leaves keys or
  items unprocessed after the retries. Before, the call resolved, and only `unprocessedKeys` or `unprocessedItems`
  showed it. `e.unprocessed` holds the keys or items as you passed them, and `e.items` the items a `batchGet` read.
  Pass `{returnUnprocessed: true}` to get the old result. Code that sets `batchRetries: 0` and retries on its own
  needs this option.
- A caller can change its array while a batch call runs. Before, a `batchPut` could lose the unprocessed items.
- An abort during the `all(delay)` wait or the backoff of `batchGet`, `batchPut` and `batchDelete` rejects the call
  at once. Before, it took effect only when the next request was sent. The error is still the SDK's `AbortError`.

## dynotable-orm-codemod 0.1.4

- A read of `unprocessedKeys` or `unprocessedItems` on a dynamoose batch result gets a TODO, because the call now
  throws instead. The migration guide names the reads that it can miss. The TODO names `returnUnprocessed`, which
  needs `dynotable-orm` 0.4.0.

## 0.3.0

### dynotable-orm

- New method `pages()` on a query and a scan: `for await (const page of M.query('id').eq('x').pages())` reads page
  by page. Each page is one request, sent when the loop asks for it, and has the shape of a one-page `exec()`
  result. `break` stops the requests, and each loop starts again at the first page. `pages({client, abortSignal})`
  sets the client and the abort signal of every request.
- `pages()` after `all()`, `count()` or `parallel()` throws an `ExpressionError`. The last two also do not compile.
- `exec()` does not change: it sends the same requests and gives the same results.

## dynotable-orm-codemod 0.1.3

- `x.save()` is proven by the rule `x.delete()`, `x.withDefaults()` and `spyOn(x, 'save')` already used, so the
  same item gets the same answer for each call. A `for…of` element of a query, scan or `batchGet` result, a `[x]`
  pattern, a fallback between two reads of one model and a `let` set only from one model now convert to
  `M.create(x, …)`. Before, they got a TODO, while `spyOn(x, 'save')` on the same item converted.
- `x.save()` on an item that is new on one path and read on another gets a TODO: `keepCreatedAt: true` would
  store a new item without `createdAt`.
- `x?.withDefaults()` becomes `(x == null ? undefined : M.withDefaults(x))`. Before, it lost its stop at `null`.
- A type assertion (`<T>x`) keeps the value, as `x as T` does.
- A TODO for an optional chain that goes on past `x?.save()`, `x?.delete()` or `x?.withDefaults()` says so,
  instead of the TODO for an unproven item.

## 0.2.3

### dynotable-orm

- Reads are faster: on the benchmark item, `get` by about 12%, a query by about 13% and an update by 8 to 11% (CPU
  time on a stub client). Each value's type is found in one lookup, and a stored item is converted in one pass
  over the schema. Stored items and write requests do not change.
- An attribute value with more than one type key (DynamoDB never returns one) is read by its first type key.

## dynotable-orm-codemod 0.1.2

- A rewrite the codemod cannot prove safe gets a `TODO(dynotable-orm-codemod)` comment, not a rewrite to a
  guessed table. `x.delete()`, `x.withDefaults()`, `spyOn(x, 'save')` and `x.save()` need a proven model (an
  import, or a const set to one or to a `model(…)` call this run converts, that the file does not change) and a
  proven item (`new M(…)`, `M.get(…)`, or an element or a `for…of` variable of a batch read, query or scan).
  `save()` proves its table only through `new M(…)` and `await M.get(…)`.
- `x.toJSON()` and `x?.toJSON()` on an item that a model read are converted also when a wrapper's item type
  declares its own `toJSON` (a read with `attributes` in a shared model factory). Before, the call stayed and
  `tsc` refused the output. A destructured field of a read (`const {createdAt} = await M.get(k)`) is not an item,
  so its `toJSON()` stays.
- Removals that touch now merge, instead of throwing `overlapping edits`. A schema declared in a `for` head, a
  catch variable and two consts that name each other get a TODO, instead of stopping the run.
- The bin exits 3 when the run throws (for example on a missing tsconfig), so a crash differs from exit 1 (a TODO
  is left).

## 0.2.2

### dynotable-orm

- A mark (`hashKey`, `rangeKey`, `index`, `combine`, `storage`) after `.default(fn)` keeps `fn`: each item calls it.
  Before, the mark called `fn` once, and every item got that one value.
- Under `unknownKeys: 'dynamoose'`, the values of a `z.record` keep their undeclared keys at any depth, on a
  whole-item write and on an update, whole or by path, as dynamoose's `key.**` does. Before, Zod stripped them.
  Only a record whose key schema is a plain string, enum, literal or template literal with no overwrite check is
  restored, and only when Zod returns every key it was given; a union of records is not. Nothing is put back below
  a transform, an overwrite check, a pipe (a codec too) or a `.catch()`.
- An update can remove one key of a `z.record` whose keys are optional (any key type but an enum or a literal),
  also when its values are required lists or objects. A record keyed by an enum or a literal keeps each key
  required.
- An update refuses to remove the `createdAt` timestamp (D18): its default would stamp the update's time as the
  creation time. dynamoose removes the attribute.

## 0.2.1

### dynotable-orm

- `update(key, changes)` and `UpdateInputOf` no longer take a key attribute as a change, in a plain field,
  `$SET`, `$REMOVE`, `$ADD` or `$DELETE`. `UpdateItem` cannot change a key, so DynamoDB rejected such an update
  at runtime; now it does not compile. Types only: the runtime is unchanged. The one-object form
  `update({...key, ...changes})` still takes the key.

## 0.2.0

### dynotable-orm

- New type `CreateInputOf<typeof M>`: what `create` takes, a `Partial` of the schema's input type. It joins
  `ItemOf`, `KeyInputOf` and `UpdateInputOf`, so each type a model infers has a name.
- TSDoc on `model()`, `ItemOf`, `KeyInputOf`, `UpdateInputOf`, `CreateInputOf` and `ModelTypesOf`.
- The README explains that the schema is the one source of every type.

## 0.1.2

### dynotable-orm

- Docs only. The package description and README call the library a dynamoose alternative.
- The README speed claim covers create and update only. On reads, dynamoose type-checks each attribute and
  dynotable-orm runs no check, so those numbers compare different work.

## 0.1.1

### dynotable-orm

- A schema from Zod's `z.compile()` (Zod 4.5 or later) is supported as a model schema, with its field marks.
  A test now covers it.

### dynotable-orm-codemod

- No changes. Released with the library through the tag workflow.

## 0.1.0

The first release of both packages. Pre-release: the API may still change before 1.0.

### dynotable-orm

- `model(name, schema, options)` with `get`, `create`, `delete`, `update`, `query`, `scan`, conditions,
  `transaction()` and the batch methods, in dynamoose call shapes, typed from the schema.
- Whole-item writes and top-level updates store the same bytes as dynamoose 4.2.0, as checked on DynamoDB
  Local. An update of a nested path does not. The known differences are listed in the migration guide.
- A `Date` and the timestamps are stored as epoch milliseconds by default, as dynamoose stores them. A
  model with `defaultDateStorage: 'iso'` stores ISO strings.
- Any Standard Schema validates whole items. The Zod 4 adapter (`dynotable-orm/zod`) adds keys, indexes,
  `combine`, Date storage and per-path checks on updates; `extendZod(z)` adds them as Zod methods.
- Raw-SDK escape hatches: `{raw: true}`, `{rawKey: true}`, `{return: 'request'}` and a per-call `client` and
  `abortSignal` (on `get`, `create`, `update`, `delete` and `transaction()`), and
  `TransactionCanceledException` reasons with `CancellationReasons` kept.
- Batches send 100 keys or 25 items per request, retry unprocessed items up to 5 times with full-jitter
  backoff from 50 ms, and return what is still left.
- `.extend()` adds helpers to a model. `converter`, `toJSON`, `fromStored`, `createTableInput` and
  `isConditionalCheckFailed` replace the dynamoose helpers.
- Fails loud with `ConfigError`, `ExpressionError`, `ValidationError` and `MarshallError` where dynamoose
  warns or sends an invalid request.
- Importing the package has no side effects. Node 24 or later; ESM and CJS.

### dynotable-orm-codemod

- Rewrites dynamoose call sites to dynotable-orm, using the TypeScript type checker.
- Converts dynamoose `Schema` definitions to Zod schemas plus model options.
- `--source` for modules that re-export dynamoose, `--target` for the import to write, `--zod` for the
  module the converted schemas import Zod from, `--dry-run`. The same as a function:
  `migrate({tsconfig, sources, target, zod, dryRun})`.
- Marks what it cannot convert with a TODO comment; a second run makes no change.
