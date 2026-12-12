# Changelog

All notable changes to `dynotable-orm` and `dynotable-orm-codemod` are recorded here.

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
