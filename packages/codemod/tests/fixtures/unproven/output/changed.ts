import {model} from 'dynotable-orm';
import {z} from 'zod';
import {NoteModel, OrderModel} from '#models';
import * as models from '#models';

// A model whose reads this file sends to another table, after its declaration. Each case changes its own model.
const schema = z.object({
  id: z.string(),
  status: z.string().optional(),
  total: z.number().optional()
});
const schemaOptions = {hashKey: 'id'} as const;
const ArchivedModel = model('Archived', schema, schemaOptions);
const read = (k: {id: string}) => ArchivedModel.get(k);

const Assigned = model('Order', schema, schemaOptions);
Assigned.get = read as typeof Assigned.get;
export async function assigned(key: {id: string}) {
  const item = await Assigned.get(key);
  // TODO(dynotable-orm-codemod): save(): only x.save() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.create(x, {overwrite: true}), plus keepCreatedAt: true for an item that was read
  await item.save();
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

const Indexed = model('Order', schema, schemaOptions);
Indexed['get'] = read as typeof Indexed.get;
export async function indexed(key: {id: string}) {
  const item = await Indexed.get(key);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

const Compound = model('Order', schema, schemaOptions);
Compound.get ||= read as typeof Compound.get;
export async function compound(key: {id: string}) {
  const item = await Compound.get(key);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

const Deleted = model('Order', schema, schemaOptions);
delete (Deleted as Partial<typeof Deleted>).get;
export async function deleted(key: {id: string}) {
  const item = await Deleted.get(key);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

Object.assign(OrderModel, {get: read});
export async function assignedImport(key: {id: string}) {
  const item = await OrderModel.get(key);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

// Changed by its name, read through the namespace.
Object.defineProperty(NoteModel, 'get', {value: read});
export async function definedImport(key: {id: string}) {
  const item = await models.NoteModel.get(key);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

const Defined = model('Order', schema, schemaOptions);
Object.defineProperties(Defined, {get: {value: read}});
export async function defined(key: {id: string}) {
  const item = await Defined.get(key);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

const Prototyped = model('Order', schema, schemaOptions);
Object.setPrototypeOf(Prototyped as object, {get: read});
export async function prototyped(key: {id: string}) {
  const item = await Prototyped.get(key);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}

// A change through an alias changes the model it names.
const Aliased = model('Order', schema, schemaOptions);
const Alias = Aliased;
Alias.get = read as typeof Alias.get;
export async function aliased(key: {id: string}) {
  const item = await Aliased.get(key);
  // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
  await item.delete();
}
