import {getEventListeners} from 'node:events';
import type {DynamoDBClient} from '@aws-sdk/client-dynamodb';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {z} from 'zod';
import {Condition, ExpressionError, model, setClient} from '../src/index.js';

type Page = {Items?: object[]; Count?: number; ScannedCount?: number; LastEvaluatedKey?: object};
const stub = (reply: (input: any) => Page = () => ({Items: [], Count: 0, ScannedCount: 0})) => {
  const inputs: any[] = [];
  const send = vi.fn(async (command: {input: unknown}, _options?: {abortSignal?: AbortSignal}) => {
    inputs.push(command.input);
    return reply(command.input);
  });
  return {client: {send} as unknown as DynamoDBClient, inputs, send};
};

const schema = z.object({
  id: z.string(),
  sk: z.number(),
  status: z.string().optional(),
  n: z.number().optional(),
  at: z.string().optional(),
  email: z.string().toLowerCase().optional()
});
const define = (client: DynamoDBClient) =>
  model('Q', schema, {
    hashKey: 'id',
    rangeKey: 'sk',
    client,
    indexes: {
      status: [
        {name: 'status-index', rangeKey: 'n'},
        {name: 'status-at', rangeKey: 'at'}
      ]
    }
  });

afterEach(() => {
  vi.useRealTimers();
});

// The literals are what a dynamoose 4.x build gives with getRequest() for the same chain and schema.
describe('the request', () => {
  const request = async (build: (M: ReturnType<typeof define>) => {exec(): Promise<unknown>}) => {
    const {client, inputs} = stub();
    await build(define(client)).exec();
    return inputs;
  };

  it("moves the key conditions into KeyConditionExpression with dynamoose's placeholders", async () => {
    expect(await request((M) => M.query({id: 'x', sk: {gt: 1}}))).toStrictEqual([
      {
        TableName: 'Q',
        KeyConditionExpression: '#qha = :qhv AND #qra > :qrv',
        ExpressionAttributeNames: {'#qha': 'id', '#qra': 'sk'},
        ExpressionAttributeValues: {':qhv': {S: 'x'}, ':qrv': {N: '1'}}
      }
    ]);
    expect(await request((M) => M.query('id').eq('x').where('sk').between(1, 3))).toStrictEqual([
      {
        TableName: 'Q',
        KeyConditionExpression: '#qha = :qhv AND #qra BETWEEN :qrv_1 AND :qrv_2',
        ExpressionAttributeNames: {'#qha': 'id', '#qra': 'sk'},
        ExpressionAttributeValues: {':qhv': {S: 'x'}, ':qrv_1': {N: '1'}, ':qrv_2': {N: '3'}}
      }
    ]);
    expect(
      await request((M) => M.query('status').eq('a').where('at').beginsWith('2026'))
    ).toStrictEqual([
      {
        TableName: 'Q',
        IndexName: 'status-at',
        KeyConditionExpression: '#qha = :qhv AND begins_with (#qra, :qrv)',
        ExpressionAttributeNames: {'#qha': 'status', '#qra': 'at'},
        ExpressionAttributeValues: {':qhv': {S: 'a'}, ':qrv': {S: '2026'}}
      }
    ]);
  });

  it('numbers the filter as dynamoose does, counting the moved key condition', async () => {
    expect(await request((M) => M.query('id').eq('x').where('n').ge(2))).toStrictEqual([
      {
        TableName: 'Q',
        KeyConditionExpression: '#qha = :qhv',
        FilterExpression: '#a1 >= :v1',
        ExpressionAttributeNames: {'#qha': 'id', '#a1': 'n'},
        ExpressionAttributeValues: {':qhv': {S: 'x'}, ':v1': {N: '2'}}
      }
    ]);
    expect(await request((M) => M.query('n').ge(2).where('id').eq('x'))).toStrictEqual([
      {
        TableName: 'Q',
        KeyConditionExpression: '#qha = :qhv',
        FilterExpression: '#a0 >= :v0',
        ExpressionAttributeNames: {'#qha': 'id', '#a0': 'n'},
        ExpressionAttributeValues: {':qhv': {S: 'x'}, ':v0': {N: '2'}}
      }
    ]);
  });

  it('runs the field transform on a filter value', async () => {
    expect(
      (await request((M) => M.query('id').eq('x').where('email').eq('A@B.C')))[0]
        .ExpressionAttributeValues
    ).toStrictEqual({
      ':qhv': {S: 'x'},
      ':v1': {S: 'a@b.c'}
    });
  });

  it('picks the index whose range key is in the conditions, else the first one on the hash', async () => {
    expect(await request((M) => M.query('status').eq('open'))).toStrictEqual([
      {
        TableName: 'Q',
        IndexName: 'status-index',
        KeyConditionExpression: '#qha = :qhv',
        ExpressionAttributeNames: {'#qha': 'status'},
        ExpressionAttributeValues: {':qhv': {S: 'open'}}
      }
    ]);
    expect(
      (await request((M) => M.query('status').eq('open').where('at').lt('z')))[0]
    ).toMatchObject({
      IndexName: 'status-at',
      KeyConditionExpression: '#qha = :qhv AND #qra < :qrv'
    });
  });

  it('sends the settings, reusing a key placeholder in the projection', async () => {
    const chain = (M: ReturnType<typeof define>) =>
      M.query('id')
        .eq('x')
        .limit(2)
        .sort('descending')
        .consistent()
        .attributes(['id', 'n'])
        .startAt({id: 'x', sk: 1});
    expect(await request(chain)).toStrictEqual([
      {
        TableName: 'Q',
        KeyConditionExpression: '#qha = :qhv',
        ExpressionAttributeNames: {'#qha': 'id', '#a1': 'n'},
        ExpressionAttributeValues: {':qhv': {S: 'x'}},
        Limit: 2,
        ExclusiveStartKey: {id: {S: 'x'}, sk: {N: '1'}},
        ConsistentRead: true,
        ScanIndexForward: false,
        ProjectionExpression: '#a1, #qha'
      }
    ]);
  });

  it('builds a scan: a filter only, an index, a count and one request per segment', async () => {
    expect(await request((M) => M.scan())).toStrictEqual([{TableName: 'Q'}]);
    expect(await request((M) => M.scan('n').gt(1).where('status').eq('a'))).toStrictEqual([
      {
        TableName: 'Q',
        FilterExpression: '#a0 > :v0 AND #a1 = :v1',
        ExpressionAttributeNames: {'#a0': 'n', '#a1': 'status'},
        ExpressionAttributeValues: {':v0': {N: '1'}, ':v1': {S: 'a'}}
      }
    ]);
    const segment = {
      TableName: 'Q',
      Limit: 5,
      IndexName: 'status-index',
      Select: 'COUNT',
      TotalSegments: 2
    };
    expect(
      await request((M) => M.scan().parallel(2).limit(5).using('status-index').count())
    ).toStrictEqual([
      {...segment, Segment: 0},
      {...segment, Segment: 1}
    ]);
    expect(await request((M) => M.scan().startAt({id: {S: 'x'}, sk: {N: '1'}}))).toStrictEqual([
      {TableName: 'Q', ExclusiveStartKey: {id: {S: 'x'}, sk: {N: '1'}}}
    ]);
  });

  it('starts at the beginning for an empty key, which DynamoDB rejects as ExclusiveStartKey', async () => {
    expect(await request((M) => M.scan().startAt({}))).toStrictEqual([{TableName: 'Q'}]);
  });

  it("refuses a parallel scan's lastKey array", () => {
    const {client} = stub();
    expect(() =>
      define(client)
        .scan()
        .startAt([{id: 'x'}] as never)
    ).toThrow(
      new ExpressionError(
        "startAt() takes one key: a parallel scan's lastKey array has one key per segment"
      )
    );
  });

  it('marshals a plain start key holding a Date by its storage', async () => {
    const {client, inputs} = stub();
    const Dated = model('D', z.object({id: z.string(), at: z.date()}), {
      hashKey: 'id',
      rangeKey: 'at',
      dates: {at: 'seconds'},
      client
    });
    await Dated.query('id')
      .eq('x')
      .startAt({id: 'x', at: new Date(1500)})
      .exec();
    expect(inputs[0].ExclusiveStartKey).toStrictEqual({id: {S: 'x'}, at: {N: '2'}});
  });

  // The iso default storage would give a string, which DynamoDB rejects for a number key.
  it('marshals a Date on a number timestamp of a start key in milliseconds', async () => {
    const {client, inputs} = stub();
    const Stamped = model('S', z.object({id: z.string(), createdAt: z.number()}), {
      hashKey: 'id',
      rangeKey: 'createdAt',
      timestamps: {createdAt: {}},
      defaultDateStorage: 'iso',
      client
    });
    await Stamped.query('id')
      .eq('x')
      .startAt({id: 'x', createdAt: new Date(1500)})
      .exec();
    expect(inputs[0].ExclusiveStartKey).toStrictEqual({id: {S: 'x'}, createdAt: {N: '1500'}});
  });

  // The client reads the request late, as an SDK middleware that waits for credentials can.
  it('exec() sends the start key and the raw filter values as they were at the call', async () => {
    const inputs: any[] = [];
    const send = async (command: {input: any}) => {
      await Promise.resolve();
      inputs.push(structuredClone(command.input));
      return {Items: []};
    };
    const start = {id: {S: 'x'}, sk: {N: '1'}};
    const raw = {
      ConditionExpression: '#n = :n',
      ExpressionAttributeNames: {'#n': 'n'},
      ExpressionAttributeValues: {':n': {N: '1'}}
    };
    const done = define({send} as unknown as DynamoDBClient)
      .scan(raw)
      .startAt(start)
      .exec();
    start.sk.N = '9';
    raw.ExpressionAttributeValues[':n'].N = '9';
    await done;
    expect(inputs).toStrictEqual([
      {
        TableName: 'Q',
        FilterExpression: '#n = :n',
        ExpressionAttributeNames: {'#n': 'n'},
        ExpressionAttributeValues: {':n': {N: '1'}},
        ExclusiveStartKey: {id: {S: 'x'}, sk: {N: '1'}}
      }
    ]);
  });

  it('numbers in/between filters and projections as dynamoose', async () => {
    expect(
      await request((M) =>
        M.query('id')
          .eq('x')
          .where('status')
          .in(['a', 'b'])
          .where('n')
          .between(1, 2)
          .attributes(['status', 'at', 'id'])
      )
    ).toStrictEqual([
      {
        TableName: 'Q',
        KeyConditionExpression: '#qha = :qhv',
        FilterExpression: '#a1 IN (:v1_1, :v1_2) AND #a2 BETWEEN :v2_1 AND :v2_2',
        ProjectionExpression: '#a1, #a3, #qha',
        ExpressionAttributeNames: {'#a1': 'status', '#a2': 'n', '#qha': 'id', '#a3': 'at'},
        ExpressionAttributeValues: {
          ':v1_1': {S: 'a'},
          ':v1_2': {S: 'b'},
          ':v2_1': {N: '1'},
          ':v2_2': {N: '2'},
          ':qhv': {S: 'x'}
        }
      }
    ]);
    expect(await request((M) => M.scan('status').eq('a').attributes(['n']))).toStrictEqual([
      {
        TableName: 'Q',
        FilterExpression: '#a0 = :v0',
        ProjectionExpression: '#a1',
        ExpressionAttributeNames: {'#a0': 'status', '#a1': 'n'},
        ExpressionAttributeValues: {':v0': {S: 'a'}}
      }
    ]);
  });

  it("renames a raw filter's placeholder that the key condition already uses", async () => {
    const raw = {
      ConditionExpression: '#qha = :qhv',
      ExpressionAttributeNames: {'#qha': 'n'},
      ExpressionAttributeValues: {':qhv': {N: '1'}}
    };
    expect(
      await request((M) => M.query('id').eq('x').where('n').eq(2).group(new Condition<any>(raw)))
    ).toStrictEqual([
      {
        TableName: 'Q',
        KeyConditionExpression: '#qha = :qhv',
        FilterExpression: '#a1 = :v1 AND (#a3 = :v2)',
        ExpressionAttributeNames: {'#qha': 'id', '#a1': 'n', '#a3': 'n'},
        ExpressionAttributeValues: {':qhv': {S: 'x'}, ':v1': {N: '2'}, ':v2': {N: '1'}}
      }
    ]);
  });
});

describe('a query no index can serve', () => {
  const rejects = async (build: (M: any) => {exec(): Promise<unknown>}, message: string) => {
    const {client, inputs} = stub();
    await expect(build(define(client)).exec()).rejects.toThrow(new ExpressionError(message));
    expect(inputs).toStrictEqual([]);
  };

  it('throws before sending without an equality on a hash key', async () => {
    await rejects(
      (M) => M.query('n').eq(1),
      'no index fits the query: it needs an equality on a hash key'
    );
  });

  it('throws before sending when the key conditions are joined with OR', async () => {
    await rejects(
      (M) => M.query('id').eq('x').or().where('n').eq(1),
      'no index fits the query: it needs an equality on a hash key'
    );
  });

  it('throws before sending when the named index has no equality on its hash key', async () => {
    await rejects(
      (M) => M.query('id').eq('x').using('status-at'),
      "the query needs an equality on the hash key 'status'"
    );
  });

  it('throws before sending on an index the model does not declare', async () => {
    await rejects(
      (M) => M.query('id').eq('x').using('nope'),
      "'nope' is not an index of the model"
    );
  });
});

describe('the result', () => {
  it('gives the converted items of a filtered query, with its counts and an own lastKey', async () => {
    const {client} = stub(() => ({
      Items: [
        {id: {S: 'x'}, at: {N: '2'}},
        {id: {S: 'x'}, at: {N: '3'}}
      ],
      Count: 2,
      ScannedCount: 5
    }));
    const Dated = model('D', z.object({id: z.string(), at: z.date()}), {
      hashKey: 'id',
      dates: {at: 'seconds'},
      client
    });
    const result = await Dated.query('id').eq('x').where('at').gt(new Date(1000)).exec();
    expect(result).toStrictEqual(
      Object.assign(
        [
          {id: 'x', at: new Date(2000)},
          {id: 'x', at: new Date(3000)}
        ],
        {lastKey: undefined, count: 2, queriedCount: 5, timesQueried: 1}
      )
    );
  });

  it('counts with ScannedCount, which dynamoose reads as an undefined QueriedCount', async () => {
    const {client} = stub(() => ({Count: 2, ScannedCount: 5}));
    expect(await define(client).query('id').eq('x').count().exec()).toStrictEqual({
      count: 2,
      queriedCount: 5
    });
  });

  it("gives a parallel scan's last key as one key, or one per unfinished segment", async () => {
    const lastAt = (segments: number[]) =>
      stub((input) => ({
        Items: [],
        Count: 0,
        ScannedCount: 0,
        ...(segments.includes(input.Segment) && {
          LastEvaluatedKey: {id: {S: `s${input.Segment}`}, sk: {N: '1'}}
        })
      })).client;
    expect(
      (
        await define(lastAt([1]))
          .scan()
          .parallel(3)
          .exec()
      ).lastKey
    ).toStrictEqual({id: 's1', sk: 1});
    expect(
      (
        await define(lastAt([0, 2]))
          .scan()
          .parallel(3)
          .exec()
      ).lastKey
    ).toStrictEqual([
      {id: 's0', sk: 1},
      {id: 's2', sk: 1}
    ]);
  });

  // `push(...items)` overflows the stack at about 126,000 items.
  it('merges a very large later page', async () => {
    const Items = Array.from({length: 200_000}, () => ({id: {S: 'x'}}));
    const {client} = stub((input) =>
      input.ExclusiveStartKey ? {Items} : {LastEvaluatedKey: {id: {S: 'x'}, sk: {N: '1'}}}
    );
    expect(await define(client).scan().all().exec()).toHaveLength(200_000);
  });

  it('waits the all() delay before each next page', async () => {
    vi.useFakeTimers();
    const {client, inputs} = stub((input) => ({
      Items: [],
      Count: 0,
      ScannedCount: 0,
      ...(!input.ExclusiveStartKey && {LastEvaluatedKey: {id: {S: 'x'}, sk: {N: '1'}}})
    }));
    const done = define(client).query('id').eq('x').all(100).exec();
    await vi.advanceTimersByTimeAsync(99);
    expect(inputs).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await done).timesQueried).toBe(2);
  });

  // The clock never moves, so only the abort can end the wait. A request after it could first wait for credentials.
  it.each([
    ['during', false],
    ['before', true]
  ])(
    'ends the all() delay on an abort %s it, with no timer or listener left',
    async (_, before) => {
      vi.useFakeTimers();
      const controller = new AbortController();
      const {signal} = controller;
      const reason = new Error('shutdown');
      const send = vi.fn().mockResolvedValue({});
      send.mockImplementationOnce(async () => {
        if (before) controller.abort(reason);
        return {Items: [], LastEvaluatedKey: {id: {S: 'x'}, sk: {N: '1'}}};
      });
      const done = define({send} as unknown as DynamoDBClient)
        .scan()
        .all(1500)
        .exec({abortSignal: signal});
      const rejected = expect(done).rejects.toMatchObject({
        name: 'AbortError',
        message: 'Request aborted',
        cause: reason
      });
      await vi.advanceTimersByTimeAsync(0);
      controller.abort(reason);
      await rejected;
      expect(send).toHaveBeenCalledTimes(1);
      expect([vi.getTimerCount(), getEventListeners(signal, 'abort')]).toStrictEqual([0, []]);
    }
  );

  it('leaves no abort listener after an all() delay that ends on time', async () => {
    vi.useFakeTimers();
    const {signal} = new AbortController();
    const {client} = stub((input) =>
      input.ExclusiveStartKey ? {} : {LastEvaluatedKey: {id: {S: 'x'}, sk: {N: '1'}}}
    );
    const done = define(client).scan().all(100).exec({abortSignal: signal});
    await vi.advanceTimersByTimeAsync(0);
    expect(getEventListeners(signal, 'abort')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(100);
    await done;
    expect(getEventListeners(signal, 'abort')).toHaveLength(0);
  });
});

describe('pages()', () => {
  /** Three pages: the filter keeps one item of the first page, and empties the second and the last page. */
  const threePages = (input: {ExclusiveStartKey?: {sk: {N: string}}}): Page => {
    const start = input.ExclusiveStartKey?.sk.N;
    if (start === '4') return {Items: [], Count: 0, ScannedCount: 1};
    if (start === '2')
      return {
        Items: [],
        Count: 0,
        ScannedCount: 2,
        LastEvaluatedKey: {id: {S: 'x'}, sk: {N: '4'}}
      };
    return {
      Items: [{id: {S: 'x'}, sk: {N: '1'}, at: {N: '2'}}],
      Count: 1,
      ScannedCount: 2,
      LastEvaluatedKey: {id: {S: 'x'}, sk: {N: '2'}}
    };
  };

  it('sends one request per page, when the loop asks for it, and gives the emptied pages too', async () => {
    const {client, inputs} = stub(threePages);
    const Dated = model('D', z.object({id: z.string(), sk: z.number(), at: z.date()}), {
      hashKey: 'id',
      rangeKey: 'sk',
      dates: {at: 'seconds'},
      client
    });
    const pages = Dated.query('id').eq('x').where('at').gt(new Date(1000)).limit(2).pages();
    expect(inputs).toStrictEqual([]);

    const seen: unknown[] = [];
    const sentInBody: number[] = [];
    for await (const page of pages) {
      seen.push(page);
      sentInBody.push(inputs.length);
    }
    expect(sentInBody).toStrictEqual([1, 2, 3]);
    const request = {
      TableName: 'D',
      KeyConditionExpression: '#qha = :qhv',
      FilterExpression: '#a1 > :v1',
      ExpressionAttributeNames: {'#qha': 'id', '#a1': 'at'},
      ExpressionAttributeValues: {':qhv': {S: 'x'}, ':v1': {N: '1'}},
      Limit: 2
    };
    expect(inputs).toStrictEqual([
      request,
      {...request, ExclusiveStartKey: {id: {S: 'x'}, sk: {N: '2'}}},
      {...request, ExclusiveStartKey: {id: {S: 'x'}, sk: {N: '4'}}}
    ]);
    expect(seen).toStrictEqual([
      Object.assign([{id: 'x', sk: 1, at: new Date(2000)}], {
        lastKey: {id: 'x', sk: 2},
        count: 1,
        queriedCount: 2,
        timesQueried: 1
      }),
      Object.assign([], {
        lastKey: {id: 'x', sk: 4},
        count: 0,
        queriedCount: 2,
        timesQueried: 1
      }),
      Object.assign([], {lastKey: undefined, count: 0, queriedCount: 1, timesQueried: 1})
    ]);
  });

  it('sends a scan as a ScanCommand and counts it as a scan', async () => {
    const {client, send} = stub(() => ({
      Items: [{id: {S: 'x'}, sk: {N: '1'}}],
      Count: 1,
      ScannedCount: 3
    }));
    const seen: unknown[] = [];
    for await (const page of define(client).scan().pages()) seen.push(page);
    expect(seen).toStrictEqual([
      Object.assign([{id: 'x', sk: 1}], {
        lastKey: undefined,
        count: 1,
        scannedCount: 3,
        timesScanned: 1
      })
    ]);
    expect(send.mock.calls[0]![0].constructor.name).toBe('ScanCommand');
  });

  it('starts each loop at the first page, with its own position, and stops at break', async () => {
    const tables: string[] = [];
    // A client can change its input in place, as an SDK middleware does: no later request may show it.
    const {client, inputs} = stub((input) => {
      tables.push(input.TableName);
      input.TableName = 'changed';
      return threePages(input);
    });
    const pages = define(client).query('id').eq('x').startAt({id: 'x', sk: 0}).pages();
    const outer: unknown[] = [];
    const inner: unknown[] = [];
    for await (const page of pages) {
      outer.push(page.lastKey);
      if (outer.length === 2) break;
      for await (const again of pages) inner.push(again.lastKey);
    }
    expect(outer).toStrictEqual([
      {id: 'x', sk: 2},
      {id: 'x', sk: 4}
    ]);
    expect(inner).toStrictEqual([{id: 'x', sk: 2}, {id: 'x', sk: 4}, undefined]);
    expect(inputs.map((input) => input.ExclusiveStartKey)).toStrictEqual([
      {id: {S: 'x'}, sk: {N: '0'}},
      {id: {S: 'x'}, sk: {N: '0'}},
      {id: {S: 'x'}, sk: {N: '2'}},
      {id: {S: 'x'}, sk: {N: '4'}},
      {id: {S: 'x'}, sk: {N: '2'}}
    ]);
    expect(tables).toStrictEqual(['Q', 'Q', 'Q', 'Q', 'Q']);
  });

  it('copies a start key in stored form at the call', async () => {
    const {client, inputs} = stub();
    const start = {id: {S: 'x'}, sk: {N: '1'}};
    const pages = define(client).scan().startAt(start).pages();
    start.sk.N = '9';
    for await (const _ of pages);
    expect(inputs).toStrictEqual([
      {TableName: 'Q', ExclusiveStartKey: {id: {S: 'x'}, sk: {N: '1'}}}
    ]);
  });

  it('reads the chain and the client at the call: a later change has no effect', async () => {
    const first = stub(() => ({
      Items: [{id: {S: 'x'}, sk: {N: '1'}}],
      Count: 1,
      ScannedCount: 1
    }));
    const other = stub();
    const Shared = model('G', schema, {hashKey: 'id', rangeKey: 'sk'});
    try {
      setClient(first.client);
      const chain = Shared.scan();
      const pages = chain.pages();
      chain.count();
      setClient(other.client);
      const seen: unknown[] = [];
      for await (const page of pages) seen.push(page);
      expect(seen).toStrictEqual([
        Object.assign([{id: 'x', sk: 1}], {
          lastKey: undefined,
          count: 1,
          scannedCount: 1,
          timesScanned: 1
        })
      ]);
      expect(first.inputs).toStrictEqual([{TableName: 'G'}]);
      expect(other.inputs).toStrictEqual([]);
    } finally {
      setClient();
    }
  });

  it('refuses at the call what it cannot read page by page, and a bad query', () => {
    const {client, inputs} = stub();
    const M: any = define(client);
    const refuses = (chain: {pages(): unknown}, message: string) =>
      expect(() => chain.pages()).toThrow(new ExpressionError(message));
    refuses(M.scan().all(), 'pages() already reads every page: remove all()');
    refuses(M.scan().all(0, 2), 'pages() already reads every page: remove all()');
    refuses(
      M.scan().count().all(),
      'pages() has no items to give after count(): use count().all().exec()'
    );
    refuses(M.scan().parallel(2), 'pages() reads one position at a time: remove parallel()');
    refuses(M.query('n').eq(1), 'no index fits the query: it needs an equality on a hash key');
    expect(inputs).toStrictEqual([]);
  });

  it("gives each request the call's client and abortSignal, and the loop the SDK's own error", async () => {
    const error = Object.assign(new Error('slow down'), {name: 'ThrottlingException'});
    const own = stub();
    const call = stub((input) => {
      if (input.ExclusiveStartKey) throw error;
      return threePages(input);
    });
    const {signal: abortSignal} = new AbortController();
    const pages = define(own.client).query('id').eq('x').pages({client: call.client, abortSignal});
    await expect(async () => {
      for await (const page of pages) expect(page.lastKey).toStrictEqual({id: 'x', sk: 2});
    }).rejects.toBe(error);
    expect(call.send).toHaveBeenCalledTimes(2);
    // By identity: toStrictEqual takes any two signals as equal.
    for (const [, options] of call.send.mock.calls) expect(options?.abortSignal).toBe(abortSignal);
    expect(own.inputs).toStrictEqual([]);
  });
});
