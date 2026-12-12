import {OrderModel} from '#models';

// Two typed consts that name each other.
const A: typeof OrderModel = B;
const B: typeof OrderModel = A;
export async function removed(id: string) {
  const item = await A.get({id});
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}
export const models = [OrderModel];
