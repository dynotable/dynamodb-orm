import {OrderModel} from '#models';

// Each item below is proven to come from OrderModel's table: an element of a list read, or made by an alias.
const Orders = OrderModel;

export async function proven(id: string) {
  const [first] = await OrderModel.scan().exec();
  await first.delete();
  for (const each of await OrderModel.scan().exec()) await each.delete();
  await (await OrderModel.query('status').eq('open').exec())[0].delete();
  await (await OrderModel.query('status').eq('open').limit(1).exec())[0].delete();
  const made = new Orders({id, status: 'open', total: 0});
  await made.delete();
}
