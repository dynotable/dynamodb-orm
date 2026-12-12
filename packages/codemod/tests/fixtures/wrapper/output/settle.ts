import {nowUnix, type Projected, type Saved, toJSON, transaction, type WithDelete} from '#db';
import {type Order, OrderModel} from '#models';

export async function settle(id: string) {
  await OrderModel.update({id}, {total: nowUnix()}, {condition: OrderModel.condition().where('status').eq('open')});
  return transaction([OrderModel.transaction.delete({id})]);
}

export async function drop(id: string) {
  await (OrderModel as WithDelete<typeof OrderModel>).delete({id});
}

export async function reopen(id: string) {
  const order = (await OrderModel.get({id})) as unknown as Saved<Order>;
  await OrderModel.create(order, {overwrite: true, keepCreatedAt: true});
}

export async function snapshot(id?: string) {
  const order = id ? ((await OrderModel.get({id})) as unknown as Projected<Order>) : undefined;
  return (order == null ? undefined : toJSON(order));
}

export async function created(id: string) {
  const {createdAt} = (await OrderModel.get({id}))!;
  return createdAt?.toJSON();
}

export const ordersTable = () => OrderModel.tableName;
