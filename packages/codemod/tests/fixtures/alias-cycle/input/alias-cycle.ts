import {OrderModel} from '#models';

// Two typed consts that name each other.
const A: typeof OrderModel = B;
const B: typeof OrderModel = A;
export async function removed(id: string) {
  const item = await A.get({id});
  await item.delete();
}
export const models = [OrderModel];
