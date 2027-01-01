import {inspect} from 'node:util';
import type {AttributeValue, DynamoDBClient} from '@aws-sdk/client-dynamodb';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {z} from 'zod';
import {model, setDefaults, UnprocessedError, ValidationError} from '../src/index.js';

type Stored = Record<string, AttributeValue>;
type Input = {RequestItems: Record<string, any>};
// `reply` answers each request; by default DynamoDB processes everything and finds every key.
const stub = (reply?: (input: Input, call: number) => object) => {
  const inputs: Input[] = [];
  const send = vi.fn(async (command: {input: Input}) => {
    inputs.push(command.input);
    if (reply) return reply(command.input, inputs.length);
    const request = command.input.RequestItems.B;
    return Array.isArray(request)
      ? {UnprocessedItems: {}}
      : {Responses: {B: request.Keys}, UnprocessedKeys: {}};
  });
  return {client: {send} as unknown as DynamoDBClient, inputs, send};
};
const define = (client: DynamoDBClient, batchRetries?: number) =>
  model(
    'B',
    z.object({
      id: z.string(),
      n: z
        .number()
        .refine((n) => n >= 0)
        .optional()
    }),
    {hashKey: 'id', client, batchRetries}
  );
const ids = (count: number) => Array.from({length: count}, (_, i) => `k${i}`);
const sizes = (inputs: Input[]) =>
  inputs.map((i) =>
    Array.isArray(i.RequestItems.B) ? i.RequestItems.B.length : i.RequestItems.B.Keys.length
  );

afterEach(() => {
  setDefaults({});
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('chunks', () => {
  it('reads 100 keys per request', async () => {
    const one = stub();
    await define(one.client).batchGet(ids(100));
    const two = stub();
    await define(two.client).batchGet(ids(101));
    expect([sizes(one.inputs), sizes(two.inputs)]).toStrictEqual([[100], [100, 1]]);
  });

  it('writes 25 items per request', async () => {
    const one = stub();
    await define(one.client).batchPut(ids(25).map((id) => ({id})));
    const two = stub();
    await define(two.client).batchDelete(ids(26));
    expect([sizes(one.inputs), sizes(two.inputs)]).toStrictEqual([[25], [25, 1]]);
  });
});

it('sends the request with the stored keys, consistent read and a projection holding the key', async () => {
  const {client, inputs} = stub();
  await define(client).batchGet(['a', {id: 'b'}], {consistent: true, attributes: ['n']});
  expect(inputs).toStrictEqual([
    {
      RequestItems: {
        B: {
          ConsistentRead: true,
          ProjectionExpression: '#a0, #a1',
          ExpressionAttributeNames: {'#a0': 'n', '#a1': 'id'},
          Keys: [{id: {S: 'a'}}, {id: {S: 'b'}}]
        }
      }
    }
  ]);
});

it('returns the items in the order of the keys, without the missing ones', async () => {
  const {client} = stub(() => ({
    Responses: {
      B: [
        {id: {S: 'c'}, n: {N: '3'}},
        {id: {S: 'a'}, n: {N: '1'}}
      ]
    }
  }));
  const result = await define(client).batchGet(['a', 'b', 'c']);
  expect([...result]).toStrictEqual([
    {id: 'a', n: 1},
    {id: 'c', n: 3}
  ]);
  expect(result.unprocessedKeys).toStrictEqual([]);
});

it('throws before sending for a key given twice', async () => {
  const {client, send} = stub();
  const M = define(client);
  await expect(M.batchGet(['a', {id: 'a'}])).rejects.toThrow('twice');
  await expect(M.batchPut([{id: 'a'}, {id: 'a', n: 1}])).rejects.toThrow('twice');
  await expect(M.batchDelete(['a', 'a'])).rejects.toThrow('twice');
  expect(send).not.toHaveBeenCalled();
});

describe('keys as DynamoDB returns them', () => {
  // The SDK returns bytes as a Uint8Array and a number in DynamoDB's normal form, not the request's bytes.
  it('places a binary key returned as a Uint8Array', async () => {
    const {client} = stub(() => ({Responses: {B: [{id: {B: new Uint8Array([1, 2])}}]}}));
    const M = model('B', z.object({id: z.instanceof(Buffer)}), {hashKey: 'id', client});
    const result = await M.batchGet([Buffer.from([1, 2])]);
    expect([[...result], result.unprocessedKeys]).toStrictEqual([[{id: Buffer.from([1, 2])}], []]);
  });

  it('places a number key returned in another notation', async () => {
    const {client} = stub(() => ({Responses: {B: [{id: {N: '1E-7'}}]}}));
    const M = model('B', z.object({id: z.number()}), {hashKey: 'id', client});
    const result = await M.batchGet([1e-7]);
    expect([[...result], result.unprocessedKeys]).toStrictEqual([[{id: 1e-7}], []]);
  });

  it('reports a binary key left unprocessed', async () => {
    vi.useFakeTimers();
    const {client} = stub(() => ({
      UnprocessedItems: {B: [{DeleteRequest: {Key: {id: {B: new Uint8Array([1, 2])}}}}]}
    }));
    const M = model('B', z.object({id: z.instanceof(Buffer)}), {hashKey: 'id', client});
    const done = M.batchDelete([Buffer.from([1, 2])], {returnUnprocessed: true});
    await vi.runAllTimersAsync();
    expect(await done).toStrictEqual({unprocessedItems: [{id: Buffer.from([1, 2])}]});
  });
});

describe('unprocessed items', () => {
  const unprocessedFirst = (input: Input, call: number) => {
    const request = input.RequestItems.B;
    if (call === 1)
      return {
        Responses: {B: request.Keys.slice(0, 1)},
        UnprocessedKeys: {B: {Keys: request.Keys.slice(1)}}
      };
    return {Responses: {B: request.Keys}};
  };

  it('are sent again after a full-jitter exponential backoff', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    // Unprocessed for the first 3 sends: the waits are 0.5 × 50 ms × 2^attempt.
    const {client, inputs} = stub((input, call) => {
      const {Keys} = input.RequestItems.B;
      return call <= 3
        ? {Responses: {B: []}, UnprocessedKeys: {B: {Keys}}}
        : {Responses: {B: Keys}};
    });
    const done = define(client).batchGet(['a']);
    // Sends at 0, 25, 75 and 175 ms.
    const sends: number[] = [];
    for (const ms of [0, 24, 1, 49, 1, 100]) {
      await vi.advanceTimersByTimeAsync(ms);
      sends.push(inputs.length);
    }
    expect(sends).toStrictEqual([1, 1, 2, 2, 3, 4]);
    expect([...(await done)]).toStrictEqual([{id: 'a'}]);
  });

  it('are only the ones DynamoDB left', async () => {
    vi.useFakeTimers();
    const {client, inputs} = stub(unprocessedFirst);
    const done = define(client).batchGet(['a', 'b']);
    await vi.runAllTimersAsync();
    expect([...(await done)]).toStrictEqual([{id: 'a'}, {id: 'b'}]);
    expect(inputs.map((i) => i.RequestItems.B.Keys)).toStrictEqual([
      [{id: {S: 'a'}}, {id: {S: 'b'}}],
      [{id: {S: 'b'}}]
    ]);
  });

  // DynamoDB processes 'a', 'p' and 'd', and never the others.
  const processed = (av: Stored) => ['a', 'p', 'd'].includes(av.id!.S!);
  const processedOnly = (input: Input) => {
    const request = input.RequestItems.B;
    if (Array.isArray(request)) {
      return {
        UnprocessedItems: {
          B: request.filter((r) => !processed(r.PutRequest?.Item ?? r.DeleteRequest.Key))
        }
      };
    }
    return {
      Responses: {B: request.Keys.filter(processed)},
      UnprocessedKeys: {B: {Keys: request.Keys.filter((k: Stored) => !processed(k))}}
    };
  };

  it("reject the call with the caller's own keys and items when the 5 retries run out", async () => {
    vi.useFakeTimers();
    const {client, send} = stub(processedOnly);
    const M = define(client);
    const q = {id: 'q', n: 2};
    const settled = Promise.allSettled([
      M.batchGet(['a', 'b']),
      M.batchPut([{id: 'p', n: 1}, q]),
      M.batchDelete(['d', 'e'])
    ]);
    await vi.runAllTimersAsync();
    const errors = (await settled).map((r) => (r as PromiseRejectedResult).reason);
    for (const e of errors) expect(e).toBeInstanceOf(UnprocessedError);
    expect(errors.map((e) => [e.message, e.unprocessed, e.items])).toStrictEqual([
      ['batchGet on B: DynamoDB left 1 of 2 keys unprocessed after 5 retries', ['b'], [{id: 'a'}]],
      [
        'batchPut on B: DynamoDB left 1 of 2 items unprocessed after 5 retries',
        [{id: 'q', n: 2}],
        undefined
      ],
      ['batchDelete on B: DynamoDB left 1 of 2 keys unprocessed after 5 retries', ['e'], undefined]
    ]);
    expect(errors[1]!.unprocessed[0]).toBe(q);
    expect(send).toHaveBeenCalledTimes(18);
  });

  it('name the table the requests used, when setDefaults() changes it during the call', async () => {
    const {client} = stub((input) => {
      setDefaults({prefix: 'new-'});
      const [[table, request]] = Object.entries(input.RequestItems) as [[string, any]];
      return Array.isArray(request)
        ? {UnprocessedItems: {[table]: request}}
        : {UnprocessedKeys: {[table]: request}};
    });
    const M = define(client, 0);
    const calls = [
      () => M.batchGet(['a']),
      () => M.batchPut([{id: 'a'}]),
      () => M.batchDelete(['a'])
    ];
    for (const call of calls) {
      setDefaults({prefix: 'old-'});
      await expect(call()).rejects.toThrow(/ on old-B: /);
    }
  });

  it('of every request are in the error, in the order of the input', async () => {
    const left = ['k101', 'k30', 'k3'];
    // DynamoDB promises no order for what it leaves.
    const {client} = stub((input) => {
      const {Keys} = input.RequestItems.B;
      const unprocessed = left.filter((id) => Keys.some((k: Stored) => k.id!.S === id));
      return {UnprocessedKeys: {B: {Keys: unprocessed.map((id) => ({id: {S: id}}))}}};
    });
    const M = define(client, 0);
    await expect(M.batchGet(ids(120))).rejects.toMatchObject({
      message: 'batchGet on B: DynamoDB left 3 of 120 keys unprocessed after 0 retries',
      unprocessed: ['k3', 'k30', 'k101']
    });
  });

  it('are returned in dynamoose shapes with returnUnprocessed', async () => {
    vi.useFakeTimers();
    const M = define(stub(processedOnly).client);
    const options = {returnUnprocessed: true};
    const done = Promise.all([
      M.batchGet(['a', 'b'], options),
      M.batchPut(
        [
          {id: 'p', n: 1},
          {id: 'q', n: 2}
        ],
        options
      ),
      M.batchDelete(['d', 'e'], options)
    ]);
    await vi.runAllTimersAsync();
    const [read, put, removed] = await done;
    expect([[...read], read.unprocessedKeys]).toStrictEqual([[{id: 'a'}], [{id: 'b'}]]);
    expect(put).toStrictEqual({unprocessedItems: [{id: 'q', n: 2}]});
    expect(removed).toStrictEqual({unprocessedItems: [{id: 'e'}]});
  });

  it('reject the call when the caller empties its array during the call', async () => {
    const {client} = stub(processedOnly);
    const M = define(client, 0);
    const keys = ['b'];
    const items = [{id: 'q'}];
    const removed = ['e'];
    const settled = Promise.allSettled([
      M.batchGet(keys),
      M.batchPut(items),
      M.batchDelete(removed)
    ]);
    for (const input of [keys, items, removed]) input.length = 0;
    const errors = (await settled).map((r) => (r as PromiseRejectedResult).reason);
    for (const e of errors) expect(e).toBeInstanceOf(UnprocessedError);
    expect(errors.map((e) => e.unprocessed)).toStrictEqual([['b'], [{id: 'q'}], ['e']]);
  });

  it('do not show in a printed or serialized error, nor do the items read', async () => {
    const {client} = stub(() => ({
      Responses: {B: [{id: {S: 'read-value'}}]},
      UnprocessedKeys: {B: {Keys: [{id: {S: 'left-value'}}]}}
    }));
    const M = define(client, 0);
    const error = await M.batchGet(['read-value', 'left-value']).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnprocessedError);
    expect(inspect(error) + JSON.stringify(error)).not.toMatch(/read-value|left-value/);
  });
});

describe('an abort', () => {
  it('ends the backoff of a batch at once', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const controller = new AbortController();
    const {client, send} = stub((input) => ({UnprocessedItems: input.RequestItems}));
    const done = define(client).batchPut([{id: 'a'}], {abortSignal: controller.signal});
    const rejected = expect(done).rejects.toMatchObject({name: 'AbortError'});
    await vi.advanceTimersByTimeAsync(0);
    // The clock never moves, so only the abort can end the wait.
    controller.abort();
    await rejected;
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('batchRetries', () => {
  it('0 sends each request once, then throws', async () => {
    const {client, send} = stub((input) => ({
      Responses: {B: []},
      UnprocessedKeys: {B: {Keys: input.RequestItems.B.Keys}}
    }));
    const M = define(client, 0);
    const error = await M.batchGet(['a']).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnprocessedError);
    expect(error).toMatchObject({name: 'UnprocessedError', items: []});
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('rejections', () => {
  it('an SDK rejection in one chunk rejects the call', async () => {
    const error = new Error('throttled');
    const {client} = stub((input, call) => {
      if (call === 2) throw error;
      return {UnprocessedItems: {}};
    });
    await expect(define(client).batchDelete(ids(30))).rejects.toBe(error);
  });

  it('a key passed without an array rejects the call, and its characters are not deleted as keys', async () => {
    const {client, send} = stub();
    await expect(define(client).batchDelete('s1' as never)).rejects.toThrow(TypeError);
    expect(send).not.toHaveBeenCalled();
  });

  it('a batchPut item the schema rejects rejects the call before sending', async () => {
    const {client, send} = stub();
    await expect(
      define(client).batchPut([
        {id: 'a', n: 1},
        {id: 'b', n: -1}
      ])
    ).rejects.toThrow(ValidationError);
    expect(send).not.toHaveBeenCalled();
  });

  // A sync rejection while the array of validations is built left the earlier async one unawaited: a Node
  // process ends on its rejection.
  it('a batchPut item that throws at once leaves no unhandled rejection of an earlier async validation', async () => {
    const {client, send} = stub();
    const Async = model(
      'B',
      z.object({id: z.string(), n: z.number().refine(async (n) => n >= 0)}),
      {hashKey: 'id', client}
    );
    const unhandled: unknown[] = [];
    const record = (e: unknown) => unhandled.push(e);
    process.on('unhandledRejection', record);
    try {
      await expect(
        Async.batchPut([
          {id: 'a', n: -1},
          {id: 'b', n: 'x' as unknown as number}
        ])
      ).rejects.toThrow(ValidationError);
      await new Promise((resolve) => setTimeout(resolve, 10));
    } finally {
      process.off('unhandledRejection', record);
    }
    expect(unhandled).toStrictEqual([]);
    expect(send).not.toHaveBeenCalled();
  });
});
