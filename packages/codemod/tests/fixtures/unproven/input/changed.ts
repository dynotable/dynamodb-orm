import dynamoose from '@acme/dynamoose';
import {NoteModel, OrderModel} from '#models';
import * as models from '#models';

// A model whose reads this file sends to another table, after its declaration. Each case changes its own model.
const schema = new dynamoose.Schema({id: {type: String, hashKey: true}, status: String, total: Number});
const ArchivedModel = dynamoose.model('Archived', schema);
const read = (k: {id: string}) => ArchivedModel.get(k);

const Assigned = dynamoose.model('Order', schema);
Assigned.get = read as typeof Assigned.get;
export async function assigned(key: {id: string}) {
  const item = await Assigned.get(key);
  await item.save();
  await item.delete();
}

const Indexed = dynamoose.model('Order', schema);
Indexed['get'] = read as typeof Indexed.get;
export async function indexed(key: {id: string}) {
  const item = await Indexed.get(key);
  await item.delete();
}

const Compound = dynamoose.model('Order', schema);
Compound.get ||= read as typeof Compound.get;
export async function compound(key: {id: string}) {
  const item = await Compound.get(key);
  await item.delete();
}

const Deleted = dynamoose.model('Order', schema);
delete (Deleted as Partial<typeof Deleted>).get;
export async function deleted(key: {id: string}) {
  const item = await Deleted.get(key);
  await item.delete();
}

Object.assign(OrderModel, {get: read});
export async function assignedImport(key: {id: string}) {
  const item = await OrderModel.get(key);
  await item.delete();
}

// Changed by its name, read through the namespace.
Object.defineProperty(NoteModel, 'get', {value: read});
export async function definedImport(key: {id: string}) {
  const item = await models.NoteModel.get(key);
  await item.delete();
}

const Defined = dynamoose.model('Order', schema);
Object.defineProperties(Defined, {get: {value: read}});
export async function defined(key: {id: string}) {
  const item = await Defined.get(key);
  await item.delete();
}

const Prototyped = dynamoose.model('Order', schema);
Object.setPrototypeOf(Prototyped as object, {get: read});
export async function prototyped(key: {id: string}) {
  const item = await Prototyped.get(key);
  await item.delete();
}

// A change through an alias changes the model it names.
const Aliased = dynamoose.model('Order', schema);
const Alias = Aliased;
Alias.get = read as typeof Alias.get;
export async function aliased(key: {id: string}) {
  const item = await Aliased.get(key);
  await item.delete();
}
