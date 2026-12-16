import {type Order, OrderModel} from '#models';

// Each item below is proven to come from OrderModel's table: an element of a list read, or made by an alias.
const Orders = OrderModel;

export async function proven(id: string) {
  const [first] = await OrderModel.scan().exec();
  await OrderModel.delete(first);
  for (const each of await OrderModel.scan().exec()) await OrderModel.delete(each);
  await OrderModel.delete((await OrderModel.query('status').eq('open').exec())[0]);
  await OrderModel.delete((await OrderModel.query('status').eq('open').limit(1).exec())[0]);
  const made = new Orders({id, status: 'open', total: 0});
  await Orders.delete(made);
}

// save() takes the same proof as delete(); a type assertion keeps the value; x?.m() stops at null.
export async function saved(id: string) {
  for (const each of await OrderModel.scan().exec()) await OrderModel.create(each, {overwrite: true, keepCreatedAt: true});
  const either = (await OrderModel.get({id})) ?? (await OrderModel.get({id: `${id}-copy`}));
  await OrderModel.create(either!, {overwrite: true, keepCreatedAt: true});
  const typed = <Order>await OrderModel.get({id});
  await OrderModel.delete(typed);
  const found = await OrderModel.get({id});
  return (found == null ? undefined : OrderModel.withDefaults(found));
}
