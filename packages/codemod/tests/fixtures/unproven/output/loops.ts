import {model} from 'dynotable-orm';
import {z} from 'zod';
import {createOrderModel, OrderModel} from '#models';

// A model bound in a loop can be another model on each pass, so the item may come from an earlier pass.
const ArchivedModel = createOrderModel();
type Data = {id: string; status: string; total: number};
declare const vi: {spyOn(target: object, member: string): unknown};
const schema = z.object({
  id: z.string(),
  status: z.string().optional(),
  total: z.number().optional()
});
const schemaOptions = {hashKey: 'id'} as const;

export async function loopVariable(data: Data) {
  let item;
  for (const M of [OrderModel, ArchivedModel]) {
    // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
    await item?.delete();
    item = new M(data);
  }
}

export async function firstPass(data: Data) {
  let item;
  for (const M of [OrderModel, ArchivedModel]) {
    if (M === OrderModel) item = new M(data);
    // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
    await item!.delete();
    // TODO(dynotable-orm-codemod): spyOn(x, 'save'): only a spy on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to spyOn(M, 'create')
    vi.spyOn(item!, 'save');
  }
}

export async function varInLoop(data: Data) {
  for (const M of [OrderModel, ArchivedModel]) {
    var item;
    if (M === OrderModel) item = new M(data);
    // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
    await item!.delete();
  }
}

export async function picked(key: {id: string}) {
  const models = [OrderModel, ArchivedModel];
  let item;
  for (let i = 0; i < models.length; i++) {
    const M = models[i];
    if (i === 0) item = await M.get(key);
    // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
    await item!.delete();
    // TODO(dynotable-orm-codemod): withDefaults(): only x.withDefaults() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.withDefaults(x)
    item!.withDefaults();
    // TODO(dynotable-orm-codemod): spyOn(x, 'save'): only a spy on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to spyOn(M, 'create')
    vi.spyOn(item!, 'save');
  }
}

// A model made in the loop: each pass makes the model of another table.
export async function perPass(data: Data, names: string[]) {
  let item;
  for (const name of names) {
    const M = model(name, schema, schemaOptions);
    if (name === names[0]) item = new M(data);
    // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
    await item!.delete();
  }
}
