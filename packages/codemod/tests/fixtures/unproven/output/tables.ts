import {model} from 'dynotable-orm';
import {z} from 'zod';
import {type Order, OrderModel} from '#models';

// Each item below may hold an item of a model other than the one the codemod could name. A rewrite would write to
// that model's table, so each gets a TODO.
const schema = z.object({
  id: z.string(),
  status: z.string().optional(),
  total: z.number().optional()
});
const schemaOptions = {hashKey: 'id'} as const;
const ArchivedModel = model('Archived', schema, schemaOptions);
type Data = {id: string; status: string; total: number};

export async function destructured(data: Data) {
  let item = new OrderModel(data);
  [item] = [new ArchivedModel(data)];
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

export async function shorthand(data: Data) {
  let item = new OrderModel(data);
  ({item} = {item: new ArchivedModel(data)});
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

export async function looped(data: Data, archived: Order[]) {
  let item = new OrderModel(data);
  for (item of archived) void item;
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

export async function loopHead(data: Data, archived: Order[], fresh: boolean) {
  for (let item of archived) {
    if (fresh) item = new OrderModel(data);
    // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
    await item.delete();
  }
}

export async function patternDefault(data: Data, archived: Order[]) {
  let item = new OrderModel(data);
  [item = new OrderModel(data)] = archived;
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

export async function redeclared(data: Data, archived: Order[]) {
  var item = new OrderModel(data);
  var item = archived[0]!;
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

export async function compound(data: Data, read: boolean) {
  let item: Order | undefined;
  if (read) item = new OrderModel(data);
  item ??= new ArchivedModel(data);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

// Only OrderModel items, but the write runs in another function: by rule, the codemod does not follow it.
export async function inClosure(data: Data) {
  let item = new OrderModel(data);
  const later = () => {
    item = new OrderModel(data);
  };
  later();
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

const M = OrderModel;
export async function shadowed(data: Data) {
  let item = new M(data);
  {
    const M = ArchivedModel;
    item = new M(data);
  }
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

export async function defaulted(keys: {id: string}[]) {
  const [item = new ArchivedModel({id: 'x', status: 'open', total: 0})] = await OrderModel.batchGet(keys);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

// A helper typed as the model's item may still read another table.
declare const Helped: typeof OrderModel & {
  safeGet(key: {id: string}): Promise<Order & {note?: string}>;
  latest(id: string): Promise<Order>;
};
export async function helpers(id: string) {
  const safe = await Helped.safeGet({id});
  // TODO(dynotable-orm-codemod): save(): only x.save() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.create(x, {overwrite: true}), plus keepCreatedAt: true for an item that was read
  await safe.save();
  const latest = await Helped.latest(id);
  // TODO(dynotable-orm-codemod): save(): only x.save() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.create(x, {overwrite: true}), plus keepCreatedAt: true for an item that was read
  await latest.save();
  const found = await Helped.safeGet({id});
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await found.delete();
}

declare const vi: {spyOn(target: object, member: string): unknown};
export async function spied(id: string) {
  const found = await Helped.safeGet({id});
  // TODO(dynotable-orm-codemod): spyOn(x, 'save'): only a spy on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to spyOn(M, 'create')
  vi.spyOn(found, 'save');
}

// Only the model named at the call can prove the table: the item's model must be that binding there.
export async function blockModel(data: Data) {
  let item;
  {
    const M = ArchivedModel;
    item = new M(data);
  }
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

export async function shadowedAtCall(data: Data) {
  const item = new M(data);
  {
    const M = ArchivedModel;
    // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
    await item.delete();
    // TODO(dynotable-orm-codemod): save(): only x.save() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.create(x, {overwrite: true}), plus keepCreatedAt: true for an item that was read
    await item.save();
    // TODO(dynotable-orm-codemod): withDefaults(): only x.withDefaults() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.withDefaults(x)
    item.withDefaults();
    // TODO(dynotable-orm-codemod): spyOn(…, 'save'): the model is not a const or an import, or another binding has its name here: spy on M.create
    vi.spyOn(item, 'save');
    return M;
  }
}

// A function's result proves no table, so its prototype spy and its item's save() both stay.
declare function getModel(name: string): typeof OrderModel;
const Factory = getModel('Orders');

export async function factorySpy(data: Data) {
  // TODO(dynotable-orm-codemod): spyOn(M.prototype, 'save'): only a model that is an import, or a const set to one or to a dynamoose model(…) call this run converts, and not changed in this file, is converted, to spyOn(M, 'create')
  vi.spyOn(Factory.prototype, 'save');
  // TODO(dynotable-orm-codemod): save(): only x.save() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.create(x, {overwrite: true}), plus keepCreatedAt: true for an item that was read
  await new Factory(data).save();
}
