# dynotable-orm: a TypeScript DynamoDB ORM and dynamoose alternative

A TypeScript ORM for DynamoDB. Define a model with Zod or any Standard Schema to get typed keys, updates,
conditions and queries. You can use it with existing dynamoose tables and migrate your code with the codemod.

The API follows dynamoose for `get`, `create`, `update`, `query`, `scan`, conditions, transactions and
batches. The schema types key fields, update paths, condition values and index names.

The equivalence suite checks that whole-item writes and top-level updates store the same bytes as
dynamoose 4.2.0 on DynamoDB Local, with three top-level exceptions. Nested paths differ.
Dynamoose writes a top-level attribute named after the path. dynotable-orm updates the nested field.
See the [migration guide](docs/migration-from-dynamoose.md#allowlisted-differences).

The schema runs its refinements on each whole-item write. The Zod 4 adapter also lets you mark keys,
indexes and Date storage on fields and validates update paths individually.

In the 2026-12-23 CPU benchmark with a stub client, dynotable-orm ran creates and updates on a schema
of about 60 attributes 123 to 1,220 times as fast as dynamoose 4.2.0. It matched or exceeded the speed
of hand-written AWS SDK code. The SDK was faster on most calls on a 5-attribute schema. The libraries
do different work on reads. Dynamoose checks each attribute's type. dynotable-orm skips that check.
See [benchmarks](docs/benchmarks.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/benchmark-order-dark.svg">
  <img alt="Bar chart, calls per second on a 60-attribute schema, higher is better. Create: dynotable-orm 23,400, hand-written AWS SDK 19,800, dynamoose 181. Get: dynotable-orm 104,000, hand-written AWS SDK 72,500, dynamoose 194. Update: dynotable-orm 69,000, hand-written AWS SDK 64,600, dynamoose 57.1. Query of 100 items: dynotable-orm 1,040, hand-written AWS SDK 673, dynamoose 2.82." src="docs/assets/benchmark-order-light.svg" width="800">
</picture>

| package                 | what it is                                          |
| ----------------------- | --------------------------------------------------- |
| `dynotable-orm`         | the library                                         |
| `dynotable-orm/zod`     | the Zod 4 adapter: field metadata and `extendZod()` |
| `dynotable-orm-codemod` | migrates dynamoose code and schemas                 |

Pre-release: the API may still change before 1.0.

## Install

```sh
npm install dynotable-orm @aws-sdk/client-dynamodb zod
```

Node 24 or later. `@aws-sdk/client-dynamodb` v3 is a peer dependency. `zod` (v4) is optional.

## 30-second example

```ts
import {DynamoDBClient} from '@aws-sdk/client-dynamodb';
import {model, setClient} from 'dynotable-orm';
import {extendZod} from 'dynotable-orm/zod';
import {z} from 'zod';

extendZod(z); // once, before you build a schema

setClient(new DynamoDBClient({region: 'eu-west-1'}));

export const User = model(
  'User',
  z.object({
    id: z.string().hashKey(),
    email: z.email().index({name: 'byEmail'}),
    plan: z.enum(['free', 'team']).default('free'),
    logins: z.number().default(0),
    createdAt: z.date().optional(),
    updatedAt: z.date().optional()
  }),
  {timestamps: true}
);

await User.create({id: 'u1', email: 'ada@example.com'});

const user = await User.get('u1'); // the item, or undefined

await User.update(
  {id: 'u1'},
  {plan: 'team', $ADD: {logins: 1}},
  {condition: User.condition().where('plan').eq('free')}
);

const found = await User.query('email').eq('ada@example.com').exec();
console.log(user?.plan, found.count);
```

`create` requires a new key by default. Pass `{overwrite: true}` to replace the item at an existing key.
TypeScript rejects a `User.update` call with the wrong path or value type.

## Types from the schema

`model()` infers the model types from the schema and its field metadata. The schema validates
whole-item writes at runtime. With the Zod adapter it also validates updates. Editing a field in the
schema changes its types and its validation together.

```ts
import {
  model,
  type CreateInputOf,
  type ItemOf,
  type KeyInputOf,
  type UpdateInputOf
} from 'dynotable-orm';
import {extendZod} from 'dynotable-orm/zod';
import {z} from 'zod';

extendZod(z);

export const Task = model(
  'Task',
  z.object({
    projectId: z.string().hashKey(),
    taskId: z.string().rangeKey(),
    status: z.enum(['open', 'done']).default('open'),
    points: z.number().int()
  })
);

export type Task = ItemOf<typeof Task>; // {projectId: string; taskId: string; status: 'open' | 'done'; points: number}
export type TaskKey = KeyInputOf<typeof Task>; // {projectId: string; taskId: string}
export type TaskChanges = UpdateInputOf<typeof Task>; // each path with its value type, plus $SET, $ADD, ...
export type NewTask = CreateInputOf<typeof Task>; // status is optional here

const key: TaskKey = {projectId: 'p1', taskId: 't1'};
const draft: NewTask = {...key, points: 3};
await Task.create(draft);
const task: Task | undefined = await Task.get(key);
console.log(task?.status);

// @ts-expect-error: the key needs taskId, the range key
await Task.get({projectId: 'p1'});

// @ts-expect-error: points is a number
await Task.update(key, {points: '3'});
```

| type                      | what it is                                                                       |
| ------------------------- | -------------------------------------------------------------------------------- |
| `ItemOf<typeof M>`        | the item a read returns: the schema's output type, as `z.infer` gives it         |
| `KeyInputOf<typeof M>`    | the key `get`, `update` and `delete` take, from the hash key and range key marks |
| `UpdateInputOf<typeof M>` | what `update` takes: each path with its value type, and the update operators     |
| `CreateInputOf<typeof M>` | what `create` takes: a `Partial` of the schema's input type                      |

A write takes the schema's input type and a read returns its output type, so a `.default()` field is
optional on `create` and always present on a read. `timestamps: true` adds no field to the types: declare
`createdAt` and `updatedAt` in the schema. Without the Zod adapter, the item type still comes from the schema,
and the keys and indexes come from the model options. The
[Zod adapter docs](https://dynotable.com/orm/zod#types-from-the-schema) have the full rules.

## Migrate from dynamoose to TypeScript and Zod

The codemod rewrites dynamoose call sites and converts each dynamoose `Schema` to a Zod schema plus model
options. It marks what it cannot convert with a TODO comment.

```sh
npm install dynotable-orm @aws-sdk/client-dynamodb zod
npm install --save-dev dynotable-orm-codemod
npx dynotable-orm-codemod tsconfig.json --dry-run   # lists the files it would change
npx dynotable-orm-codemod tsconfig.json
```

The project must still resolve `dynamoose` when the codemod runs, so remove dynamoose after the last run.
Then fix each TODO, check the [Date storage](docs/migration-from-dynamoose.md#the-date-storage-trap) of
every model that reads an existing table, and run your type check and tests. The
[migration guide](docs/migration-from-dynamoose.md) lists every changed API.

## The Zod adapter

`dynotable-orm/zod` attaches DynamoDB metadata to Zod fields. Use the functions, or call `extendZod(z)` once
to get the same marks as methods. Each mark returns a new schema and never changes the one you pass.

```ts
import {model} from 'dynotable-orm';
import {hashKey, index, rangeKey, storage} from 'dynotable-orm/zod';
import {z} from 'zod';

export const Session = model(
  'Session',
  z.object({
    userId: hashKey(z.string()),
    startedAt: rangeKey(z.number()),
    device: index(z.string(), {name: 'byDevice', rangeKey: 'startedAt'}),
    expiresAt: storage(z.date(), 'seconds')
  })
);
```

You can also give the same settings as model options (`hashKey`, `rangeKey`, `indexes`, `dates`, `combine`).
If a field and a model option give different values for the same setting, `model()` throws a
`ConfigError`. Tools that use your schemas can read a field's metadata with `getDynamoMeta(schema)`.

`combine(z.string(), ['a', 'b'], '#')` makes a field the join of other fields, as dynamoose's `COMBINE`
type does. The separator defaults to `,`.

Models accept a schema from `z.compile()` (Zod 4.5 or later) and keep its field metadata. Mark the
fields before compiling the object. Each mark returns a new, uncompiled schema.

## Model options

| option                | what it does                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| `hashKey`, `rangeKey` | the key attributes, unless a field marks them                                                            |
| `indexes`             | `{field: {name, type: 'global' \| 'local', rangeKey, project}}`, or an array of them                     |
| `dates`               | `{path: 'iso' \| 'milliseconds' \| 'seconds'}`: the storage of a Date path                               |
| `defaultDateStorage`  | the storage of every other Date, timestamps included. Default `'milliseconds'`, as dynamoose             |
| `combine`             | `{target: {sources, separator}}`                                                                         |
| `timestamps`          | `true`, or `{createdAt: {name, storage}, updatedAt: {name, storage}}`                                    |
| `set`                 | the whole-item hook, see the [migration guide](docs/migration-from-dynamoose.md#the-whole-item-set-hook) |
| `prefix`, `suffix`    | the table name is `${prefix}${name}${suffix}`; overrides `setDefaults()`                                 |
| `client`              | the `DynamoDBClient` of this model; overrides `setClient()`                                              |
| `batchRetries`        | how often a batch resends what DynamoDB left unprocessed. Default `5`; `0` sends each request once       |
| `unknownKeys`         | `'zod'` (default) or `'dynamoose'`, see [unknown keys](docs/migration-from-dynamoose.md#unknown-keys)    |

Without `setClient()` or a `client` option, the first call builds `new DynamoDBClient({})`, which reads
the region and credentials from the environment.

## The API

- `model(name, schema, options)` returns the model: `get`, `create`, `update`, `delete`, `query`, `scan`,
  `batchGet`, `batchPut`, `batchDelete`, `condition()`, `fromStored(raw)`, `withDefaults(item)`,
  `createTableInput()` and `extend(methods)`.
- `for await (const page of M.query(…).pages())` reads a query or a scan page by page, one request per page.
- A batch call throws an `UnprocessedError` when keys or items are left unprocessed after the retries. With
  `{returnUnprocessed: true}` it returns them instead, see [Batches](docs/migration-from-dynamoose.md#batches).
- `M.transaction.create`, `update`, `delete` and `condition` build the entries of `transaction([...])`.
- `setClient`, `getClient`, `setDefaults({prefix, suffix})`, `Condition`, `ifNotExists`,
  `isConditionalCheckFailed`, `orm` (the spy target for `transaction()`), and the errors `ConfigError`,
  `ExpressionError`, `UnprocessedError`, `ValidationError` and `MarshallError`.
- Every call takes a per-call `client` and `abortSignal` (queries and scans in `exec({…})` or `pages({…})`).
  A client that has the request's method (the SDK's aggregated `DynamoDB`) gets that method call, as dynamoose
  made it.

Dates are stored as epoch milliseconds, as dynamoose stores them, unless you set `defaultDateStorage` or a
field's storage (`'iso'`, `'milliseconds'` or `'seconds'`). A codebase whose items hold ISO strings sets
`defaultDateStorage: 'iso'` on each model: see the
[Date storage trap](docs/migration-from-dynamoose.md#the-date-storage-trap).

## Without Zod

You can validate whole items with any [Standard Schema](https://standardschema.dev). Set keys, indexes
and Date storage in the model options. Standard Schema validates a complete value. Without the Zod
adapter, the ORM skips schema validation for partial updates and leaves keys and condition values as provided.

## Docs

The documentation site is [dynotable.com/orm](https://dynotable.com/orm):

- [Getting started](https://dynotable.com/orm/getting-started)
- [The Zod adapter](https://dynotable.com/orm/zod)
- [Migrating from dynamoose](https://dynotable.com/orm/migrate-from-dynamoose)
- [The codemod](https://dynotable.com/orm/codemod)
- [Benchmarks](https://dynotable.com/orm/benchmarks)
- [API reference](https://dynotable.com/orm/api-model)

In this repository: the [migration guide](docs/migration-from-dynamoose.md) and the
[benchmarks](docs/benchmarks.md). The TSDoc in the package types is the API reference too.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report a security issue as [SECURITY.md](SECURITY.md) says, not in a
public issue.

## License

MIT © DynoTable
