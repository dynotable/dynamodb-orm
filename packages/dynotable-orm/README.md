# dynotable-orm

A TypeScript ORM for DynamoDB and an alternative to dynamoose. Define a model with Zod or any Standard
Schema to get typed keys, updates, conditions and queries. Whole-item writes and top-level updates
store the same bytes as dynamoose 4.2.0, with three top-level exceptions. Nested updates store data
differently. The migration guide explains where the behavior differs.

```sh
npm install dynotable-orm @aws-sdk/client-dynamodb zod
```

Requires Node 24 or later and `@aws-sdk/client-dynamodb` v3 as a peer dependency. If you use `zod`
(v4), its adapter is at `dynotable-orm/zod`.

- [Documentation](https://dynotable.com/orm)
- [README, with a 30-second example](https://github.com/dynotable/dynamodb-orm#readme)
- [Migrating from dynamoose](https://github.com/dynotable/dynamodb-orm/blob/main/docs/migration-from-dynamoose.md)
- [Benchmarks](https://github.com/dynotable/dynamodb-orm/blob/main/docs/benchmarks.md)

MIT © DynoTable
