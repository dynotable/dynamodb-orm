import type {
  AttributeValue,
  BatchGetItemCommandInput,
  DynamoDBClient,
  WriteRequest
} from '@aws-sdk/client-dynamodb';
import {send, wait} from './client.js';
import {ExpressionError, UnprocessedError} from './errors.js';
import {unmarshallItem} from './marshall.js';
import {fromStoredItem} from './pipeline.js';
import type {ModelContext} from './query.js';
import type {
  BatchGetOptions,
  BatchGetResponse,
  BatchOptions,
  CallOptions,
  Item,
  StoredItem
} from './types.js';

const GET_LIMIT = 100;
const WRITE_LIMIT = 25;
const BASE_DELAY_MS = 50;

// DynamoDB returns a number key in its own normal form ("1E-7" for "1e-7") and bytes as a Uint8Array, so a key
// is compared by its value: a number as digits and exponent, bytes as base64.
function numberId(n: string): string {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(n.trim());
  if (m === null) return n;
  const [, sign, int = '', frac = '', exp = '0'] = m;
  let digits = (int + frac).replace(/^0+/, '');
  if (digits === '') return '0';
  let e = Number(exp) - frac.length;
  const zeros = digits.length - digits.replace(/0+$/, '').length;
  digits = digits.slice(0, digits.length - zeros);
  e += zeros;
  return `${sign === '-' ? '-' : ''}${digits}e${e}`;
}
export const attributeId = (v: AttributeValue | undefined): string => {
  if (v?.S !== undefined) return `S${v.S}`;
  if (v?.N !== undefined) return `N${numberId(v.N)}`;
  if (v?.B !== undefined)
    return `B${Buffer.from(v.B.buffer, v.B.byteOffset, v.B.byteLength).toString('base64')}`;
  return JSON.stringify(v);
};
const idOf = (keyNames: readonly string[], item: StoredItem) =>
  JSON.stringify(keyNames.map((k) => attributeId(item[k])));

/**
 * One input of a batch, as the caller passed it, with the key or the item it is stored as. Made before the first
 * request: the caller can change its array while the call runs.
 */
interface Entry<T> {
  input: T;
  stored: StoredItem;
}

// DynamoDB rejects a whole batch that names one key twice, so the call fails before anything is sent.
function withIds<T>(
  keyNames: readonly string[],
  entries: readonly Entry<T>[]
): (Entry<T> & {id: string})[] {
  const seen = new Set<string>();
  return entries.map((entry) => {
    const id = idOf(keyNames, entry.stored);
    if (seen.has(id)) throw new ExpressionError(`the batch holds the key ${id} twice`);
    seen.add(id);
    return {...entry, id};
  });
}

// Each chunk is sent again, after a full-jitter exponential backoff, until DynamoDB has processed all of
// it or the retries run out. Chunks run in parallel; resolves to the ids still unprocessed.
async function sendChunks(
  {keyNames, batchRetries}: ModelContext,
  entries: readonly Entry<unknown>[],
  size: number,
  {abortSignal}: CallOptions,
  send: (chunk: StoredItem[]) => Promise<StoredItem[]>
): Promise<Set<string>> {
  const items = entries.map((e) => e.stored);
  const chunks: StoredItem[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  const left = await Promise.all(
    chunks.map(async (chunk) => {
      let pending = chunk;
      for (let attempt = 0; ; attempt++) {
        pending = await send(pending);
        if (pending.length === 0 || attempt >= batchRetries) return pending;
        await wait(Math.random() * BASE_DELAY_MS * 2 ** attempt, abortSignal);
      }
    })
  );
  return new Set(left.flat().map((item) => idOf(keyNames, item)));
}

// Throws unless the caller asked for what is left. The error holds the caller's own keys and items: a stored key
// passed again would go through the key transforms twice.
function throwIfLeft<T>(
  call: 'batchGet' | 'batchPut' | 'batchDelete',
  table: string,
  {batchRetries}: ModelContext,
  {returnUnprocessed}: BatchOptions,
  left: readonly Entry<T>[],
  total: number,
  items?: Item[]
): void {
  if (left.length === 0 || returnUnprocessed) return;
  const noun = call === 'batchPut' ? 'items' : 'keys';
  throw new UnprocessedError(
    `${call} on ${table}: DynamoDB left ${left.length} of ${total} ${noun} unprocessed after ${batchRetries} retries`,
    left.map((e) => e.input),
    items
  );
}

export async function batchGet(
  context: ModelContext,
  keys: readonly unknown[],
  toKey: (key: unknown) => StoredItem,
  options: BatchGetOptions
): Promise<BatchGetResponse<Item>> {
  const {keyNames} = context;
  const plan = context.plan();
  const entries = withIds(
    keyNames,
    keys.map((input) => ({input, stored: toKey(input)}))
  );
  const table = context.tableName();
  const client = context.client(options);
  const request: Omit<NonNullable<BatchGetItemCommandInput['RequestItems']>[string], 'Keys'> = {};
  if (options.consistent !== undefined) request.ConsistentRead = options.consistent;
  if (options.attributes) {
    // The key attributes are always read: they place each item at its key's position.
    const names = [...new Set([...options.attributes, ...keyNames])];
    request.ProjectionExpression = names.map((_, i) => `#a${i}`).join(', ');
    request.ExpressionAttributeNames = Object.fromEntries(names.map((a, i) => [`#a${i}`, a]));
  }
  const found = new Map<string, StoredItem>();
  const unprocessed = await sendChunks(context, entries, GET_LIMIT, options, async (Keys) => {
    const {Responses, UnprocessedKeys} = await send(
      client,
      'batchGetItem',
      {RequestItems: {[table]: {...request, Keys}}},
      options.abortSignal
    );
    for (const item of Responses?.[table] ?? []) found.set(idOf(keyNames, item), item);
    return UnprocessedKeys?.[table]?.Keys ?? [];
  });
  const items = entries.flatMap(({id}) => {
    const item = found.get(id);
    return item ? [fromStoredItem(plan, item)] : [];
  });
  const left = entries.filter(({id}) => !found.has(id) && unprocessed.has(id));
  throwIfLeft('batchGet', table, context, options, left, entries.length, items);
  return Object.assign(items, {unprocessedKeys: left.map((e) => unmarshallItem(e.stored))});
}

/** Where a batch goes. Read at the call: a later `setDefaults` or `setClient` has no effect on it. */
interface Target {
  table: string;
  client: DynamoDBClient;
}
const targetOf = (context: ModelContext, options: CallOptions): Target => ({
  table: context.tableName(),
  client: context.client(options)
});

/** Resolves to the entries left unprocessed, in the order of the input. */
async function batchWrite<T>(
  call: 'batchPut' | 'batchDelete',
  context: ModelContext,
  {table, client}: Target,
  given: readonly Entry<T>[],
  toRequest: (stored: StoredItem) => WriteRequest,
  options: BatchOptions
): Promise<Entry<T>[]> {
  const entries = withIds(context.keyNames, given);
  const unprocessed = await sendChunks(context, entries, WRITE_LIMIT, options, async (chunk) => {
    const {UnprocessedItems} = await send(
      client,
      'batchWriteItem',
      {RequestItems: {[table]: chunk.map(toRequest)}},
      options.abortSignal
    );
    return (UnprocessedItems?.[table] ?? []).map(
      (r) => (r.PutRequest?.Item ?? r.DeleteRequest?.Key)!
    );
  });
  const left = entries.filter(({id}) => unprocessed.has(id));
  throwIfLeft(call, table, context, options, left, entries.length);
  return left;
}

/** `unprocessedItems` holds the caller's items that are still unwritten, so they can be passed again. */
export async function batchPut<T>(
  context: ModelContext,
  items: readonly T[],
  toItem: (item: T) => StoredItem | Promise<StoredItem>,
  options: BatchOptions
): Promise<{unprocessedItems: T[]}> {
  const target = targetOf(context, options);
  // Async, so an item that throws while the array is built rejects instead: an earlier item's pending
  // validation is still awaited by Promise.all, and its rejection is handled.
  const entries = await Promise.all(
    items.map(async (input) => ({input, stored: await toItem(input)}))
  );
  const left = await batchWrite(
    'batchPut',
    context,
    target,
    entries,
    (Item) => ({PutRequest: {Item}}),
    options
  );
  return {unprocessedItems: left.map((e) => e.input)};
}

/** `unprocessedItems` holds the stored keys, as `batchGet`'s `unprocessedKeys` and dynamoose's results do. */
export async function batchDelete(
  context: ModelContext,
  keys: readonly unknown[],
  toKey: (key: unknown) => StoredItem,
  options: BatchOptions
): Promise<{unprocessedItems: Item[]}> {
  const entries = keys.map((input) => ({input, stored: toKey(input)}));
  const left = await batchWrite(
    'batchDelete',
    context,
    targetOf(context, options),
    entries,
    (Key) => ({DeleteRequest: {Key}}),
    options
  );
  return {unprocessedItems: left.map((e) => unmarshallItem(e.stored))};
}
