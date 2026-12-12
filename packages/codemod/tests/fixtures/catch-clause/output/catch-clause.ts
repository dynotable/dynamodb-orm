import {type Order} from '#models';

// A catch clause's variable has no declaration list.
export async function caught() {
  try {
    void 0;
  } catch (e) {
    // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
    await (e as Order).delete();
    // TODO(dynotable-orm-codemod): save(): only new M(...).save() and x.save() on a const x = new M(...) or x = await M.get(...) of the same function, with M an import, or a const set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, are converted: use M.create(item, {overwrite: true}), plus keepCreatedAt: true for an item that was read
    await (e as Order).save();
  }
}
