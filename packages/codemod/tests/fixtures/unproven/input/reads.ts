import {createOrderModel, type Customer, NoteModel, type Order, OrderModel} from '#models';

// Each value below is not an item read from the model's table, though a model read it.
const ArchivedModel = createOrderModel();

// A model whose get reads another table.
export async function overridden(key: {id: string}) {
  const M = Object.assign(createOrderModel(), {get: (k: {id: string}) => ArchivedModel.get(k)});
  const item = await M.get(key);
  await item.save();
  const other = await M.get(key);
  await other.delete();
}

// A model a function returns, which may read another table too.
const wrap = (m: typeof OrderModel) =>
  Object.assign(m, {get: (k: {id: string}) => ArchivedModel.get(k)});
export async function wrapped(key: {id: string}) {
  const M = wrap(OrderModel);
  const item = await M.get(key);
  await item.save();
  const other = await M.get(key);
  await other.delete();
}

// A local binding named undefined is not the absent value.
export async function shadowedUndefined(key: {id: string}) {
  // oxlint-disable-next-line no-shadow-restricted-names
  const undefined = await ArchivedModel.get(key);
  const item = (await OrderModel.get(key)) ?? undefined;
  await item.delete();
}

// A field of an item, through a pattern.
export async function destructured(id: string) {
  const {customer} = await NoteModel.get({id});
  await customer.delete();
  return customer.withDefaults();
}

export async function loopPattern() {
  for (const {customer} of await NoteModel.scan().exec()) await customer.delete();
}

export async function nestedPattern() {
  const [{customer: c2}] = await NoteModel.scan().exec();
  await c2.delete();
}

// A list cast to an item, read by a pattern and by a key.
export async function listAsItem() {
  const {customer} = (await NoteModel.scan().exec()) as unknown as {customer: Customer};
  await customer.delete();
  await ((await NoteModel.scan().exec()) as unknown as {customer: Customer})['customer'].delete();
}

// An item cast to a list.
export async function castToList(id: string) {
  const [child] = (await OrderModel.get({id})) as unknown as Order[];
  await child.delete();
}

// A field of an item, through an element access.
export async function indexed(id: string) {
  const c = (await NoteModel.get({id}))['customer'];
  await c.delete();
  await (await NoteModel.get({id}))['customer'].delete();
  await (await NoteModel.query('id').eq(id).exec())[0]['customer'].delete();
}

// A field of an item named like a query member.
export async function member(id: string) {
  await (await NoteModel.get({id})).transaction.delete();
}
