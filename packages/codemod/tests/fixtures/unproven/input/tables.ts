import dynamoose from '@acme/dynamoose';
import {type Order, OrderModel} from '#models';

// Each item below may hold an item of a model other than the one the codemod could name. A rewrite would write to
// that model's table, so each gets a TODO.
const schema = new dynamoose.Schema({id: {type: String, hashKey: true}, status: String, total: Number});
const ArchivedModel = dynamoose.model<Order>('Archived', schema);
type Data = {id: string; status: string; total: number};

export async function destructured(data: Data) {
  let item = new OrderModel(data);
  [item] = [new ArchivedModel(data)];
  await item.delete();
}

export async function shorthand(data: Data) {
  let item = new OrderModel(data);
  ({item} = {item: new ArchivedModel(data)});
  await item.delete();
}

export async function looped(data: Data, archived: Order[]) {
  let item = new OrderModel(data);
  for (item of archived) void item;
  await item.delete();
}

export async function loopHead(data: Data, archived: Order[], fresh: boolean) {
  for (let item of archived) {
    if (fresh) item = new OrderModel(data);
    await item.delete();
  }
}

export async function patternDefault(data: Data, archived: Order[]) {
  let item = new OrderModel(data);
  [item = new OrderModel(data)] = archived;
  await item.delete();
}

export async function redeclared(data: Data, archived: Order[]) {
  var item = new OrderModel(data);
  var item = archived[0]!;
  await item.delete();
}

export async function compound(data: Data, read: boolean) {
  let item: Order | undefined;
  if (read) item = new OrderModel(data);
  item ??= new ArchivedModel(data);
  await item.delete();
}

// Only OrderModel items, but the write runs in another function: by rule, the codemod does not follow it.
export async function inClosure(data: Data) {
  let item = new OrderModel(data);
  const later = () => {
    item = new OrderModel(data);
  };
  later();
  await item.delete();
}

const M = OrderModel;
export async function shadowed(data: Data) {
  let item = new M(data);
  {
    const M = ArchivedModel;
    item = new M(data);
  }
  await item.delete();
}

export async function defaulted(keys: {id: string}[]) {
  const [item = new ArchivedModel({id: 'x', status: 'open', total: 0})] = await OrderModel.batchGet(keys);
  await item.delete();
}

// A helper typed as the model's item may still read another table.
declare const Helped: typeof OrderModel & {
  safeGet(key: {id: string}): Promise<Order & {note?: string}>;
  latest(id: string): Promise<Order>;
};
export async function helpers(id: string) {
  const safe = await Helped.safeGet({id});
  await safe.save();
  const latest = await Helped.latest(id);
  await latest.save();
  const found = await Helped.safeGet({id});
  await found.delete();
}

declare const vi: {spyOn(target: object, member: string): unknown};
export async function spied(id: string) {
  const found = await Helped.safeGet({id});
  vi.spyOn(found, 'save');
}

// Only the model named at the call can prove the table: the item's model must be that binding there.
export async function blockModel(data: Data) {
  let item;
  {
    const M = ArchivedModel;
    item = new M(data);
  }
  await item.delete();
}

export async function shadowedAtCall(data: Data) {
  const item = new M(data);
  {
    const M = ArchivedModel;
    await item.delete();
    await item.save();
    item.withDefaults();
    vi.spyOn(item, 'save');
    return M;
  }
}

// A function's result proves no table, so its prototype spy and its item's save() both stay.
declare function getModel(name: string): typeof OrderModel;
const Factory = getModel('Orders');

export async function factorySpy(data: Data) {
  vi.spyOn(Factory.prototype, 'save');
  await new Factory(data).save();
}
