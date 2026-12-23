# Benchmarks

These numbers measure the CPU that a call costs inside the process. A stub client returns canned responses,
so they contain no network time. In a real call, DynamoDB's latency is usually larger than the
dynotable-orm and hand-written SDK numbers.

How to run the benchmark, and the details of each contender and operation, are in
[`packages/dynotable-orm/benchmarks/README.md`](../packages/dynotable-orm/benchmarks/README.md).

## Results

**A create or update on a schema of about 60 attributes is 123 to 1,220 times faster than dynamoose 4.2.0, and
as fast as hand-written AWS SDK code or faster. On a 5-attribute schema, hand-written SDK code is faster on
most calls.**

On get and query, dynamoose 4.2.0 type-checks each attribute of every item it reads. dynotable-orm runs no
check on read, so those rows compare different work.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/benchmark-order-dark.svg">
  <img alt="Bar chart, calls per second on a 60-attribute schema, higher is better. Create: dynotable-orm 23,400, hand-written AWS SDK 19,800, dynamoose 181. Get: dynotable-orm 104,000, hand-written AWS SDK 72,500, dynamoose 194. Update: dynotable-orm 69,000, hand-written AWS SDK 64,600, dynamoose 57.1. Query of 100 items: dynotable-orm 1,040, hand-written AWS SDK 673, dynamoose 2.82." src="assets/benchmark-order-light.svg" width="800">
</picture>

Measured on 2026-12-23 with `pnpm bench --gate` on Node 26, 20 interleaved rounds. Each panel of the chart has its own
scale. Calls per second is the median over the rounds; 1,000,000 divided by it is the CPU µs per call.
"Times faster" is the median of the per-round ratios, with its 99% confidence interval.

### Large schema (`order`, about 60 attributes)

Calls per second, higher is better:

| Operation         | dynotable-orm | Hand-written SDK | dynamoose 4.2.0 | Times faster than dynamoose |
| ----------------- | ------------: | ---------------: | --------------: | --------------------------: |
| create            |        23,400 |           19,800 |             181 |             123× [105, 141] |
| get               |       104,000 |           72,500 |             194 |             527× [517, 550] |
| update            |        69,000 |           64,600 |            57.1 |       1,220× [1,180, 1,260] |
| nested update     |        76,000 |           67,200 |  not comparable |                           - |
| query (100 items) |         1,040 |              673 |            2.82 |             372× [336, 387] |

**Nested update has no dynamoose number.** The call is
`update(key, {$SET: {'notification.status': 'SENT', 'details.refundedAmount': 4250}})`. dynamoose 4.2.0
writes each path as one top-level attribute with that name (`notification.status`), not as a change to the
nested field. It does different work, so the benchmark does not time it.

On the large schema dynotable-orm is faster than hand-written SDK code on get, update and query, and the same
on create (its 99% interval of the CPU ratio is 0.82 to 1.07). The reason: `@aws-sdk/util-dynamodb`'s
`marshall` and `unmarshall` cost more than this library's own conversion.

## The CI gate

The CI workflow runs the gate on every pull request, against the build of its base commit. Only `create`,
`get` and `update` on `order` are gated. A gated row passes when its whole 99% interval meets both targets,
and the lib is not significantly slower than the base:

- lib/raw at most 1.5× (the lib's CPU over hand-written SDK code's);
- dynamoose/lib at least 10× (dynamoose's CPU over the lib's);
- no regression of more than 15% against the base (p < 0.01).

An interval that straddles a target is too noisy to call. The row runs again, and the gate fails when it
still does not pass. A target never passes by default. The run above passed on the first try. Its
create was 14.5% faster than the base's, which runs the same create code: that row is the noisiest.

## Other libraries

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/benchmark-small-dark.svg">
  <img alt="Bar chart, calls per second on a 5-attribute schema, higher is better. Create: dynotable-orm 493,000, hand-written AWS SDK 633,000, dynamoose 4,590, ElectroDB 35,500, dynamodb-toolbox 91,700. Get: dynotable-orm 1,010,000, hand-written AWS SDK 840,000, dynamoose 4,880, ElectroDB 50,300, dynamodb-toolbox 105,000. Update: dynotable-orm 444,000, hand-written AWS SDK 794,000, dynamoose 3,290, ElectroDB 27,200, dynamodb-toolbox 60,600. Query of 100 items: dynotable-orm 28,100, hand-written AWS SDK 37,500, dynamoose 135, ElectroDB 6,330, dynamodb-toolbox 2,040." src="assets/benchmark-small-light.svg" width="800">
</picture>

`pnpm bench:competitors` runs all five contenders in one process on the `small` schema (5 flat attributes, one
global index), with 10 interleaved rounds of 200 ms. It is local only, not in CI. Compare numbers only within
this table: they come from one run, and a different run gives different absolute numbers.

Calls per second, higher is better:

| Operation         | dynotable-orm | Hand-written SDK | dynamoose 4.2.0 | ElectroDB 3.9.3 | dynamodb-toolbox 2.11.1 |
| ----------------- | ------------: | ---------------: | --------------: | --------------: | ----------------------: |
| create            |       493,000 |          633,000 |           4,590 |          35,500 |                  91,700 |
| get               |     1,010,000 |          840,000 |           4,880 |          50,300 |                 105,000 |
| update            |       444,000 |          794,000 |           3,290 |          27,200 |                  60,600 |
| query (100 items) |        28,100 |           37,500 |             135 |           6,330 |                   2,040 |

- dynotable-orm is faster than dynamoose, ElectroDB and dynamodb-toolbox on every row. Against dynamoose, it
  is 107 to 209 times faster (the ratio of the medians).
- **Hand-written SDK code is faster than dynotable-orm on three rows:** create (1.28 times), update (1.79
  times) and query (1.33 times). A one-field update shows the fixed cost of the lib's update path: it checks
  the input and builds the expression, where hand-written code writes one `SET`. dynotable-orm is faster on
  get (1.20 times) in this run. In the `--gate` run of the same day, hand-written code was faster on all four
  rows: create 1.60, get 1.17, update 2.54 and query 1.87 times. None of these rows is gated.
- ElectroDB and dynamodb-toolbox talk to a DocumentClient. Its stub marshalls the input and unmarshalls the
  output, as the real one does, so every contender pays for the conversion. ElectroDB stores its own key
  templates and entity attributes; dynamodb-toolbox runs with its entity attribute and timestamps off.

These are CPU numbers for one small schema. They say nothing about features, about other schemas, or about
network time.

## Method

- **Contenders.** `lib` is this package's built `dist`. `raw` is hand-written SDK code: a Zod `parse` of the
  same input, then `@aws-sdk/util-dynamodb` `marshall` on a write and `unmarshall` on a read. `dynamoose` is
  dynamoose 4.2.0 from npm, pinned in devDependencies, making the same calls. `base` is the build of the base
  commit, for the regression rule.
- **Same work.** Before any timing, a smoke test checks that each contender sends the same literal request
  and returns the same items. Where a library cannot do the same work, it has no number on that row.
- **Schemas.** `order` declares about 60 attributes: nested objects with checks, a list of objects with
  multi-type attributes, schemaless objects, a Set, enums, three global indexes and ISO timestamps. Its
  sample item has 35 top-level attributes and 153 leaf values. `small` has 5 flat attributes and one global
  index.
- **Operations.** `create`, `get`, `update` (top-level fields), `update-nested` (one nested `$SET`, `order`
  only), and `query` returning 100 items.
- **Rounds.** Every contender warms up. Each round then measures each contender for a fixed time, with `gc()`
  before each measurement, and the order of the contenders reverses every round. Inputs are made outside the
  timed part.
