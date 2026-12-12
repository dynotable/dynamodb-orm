import dynamoose from '@acme/dynamoose';
import {createOrderModel, OrderModel} from '#models';

// A model bound in a loop can be another model on each pass, so the item may come from an earlier pass.
const ArchivedModel = createOrderModel();
type Data = {id: string; status: string; total: number};
declare const vi: {spyOn(target: object, member: string): unknown};
const schema = new dynamoose.Schema({id: {type: String, hashKey: true}, status: String, total: Number});

export async function loopVariable(data: Data) {
  let item;
  for (const M of [OrderModel, ArchivedModel]) {
    await item?.delete();
    item = new M(data);
  }
}

export async function firstPass(data: Data) {
  let item;
  for (const M of [OrderModel, ArchivedModel]) {
    if (M === OrderModel) item = new M(data);
    await item!.delete();
    vi.spyOn(item!, 'save');
  }
}

export async function varInLoop(data: Data) {
  for (const M of [OrderModel, ArchivedModel]) {
    var item;
    if (M === OrderModel) item = new M(data);
    await item!.delete();
  }
}

export async function picked(key: {id: string}) {
  const models = [OrderModel, ArchivedModel];
  let item;
  for (let i = 0; i < models.length; i++) {
    const M = models[i];
    if (i === 0) item = await M.get(key);
    await item!.delete();
    item!.withDefaults();
    vi.spyOn(item!, 'save');
  }
}

// A model made in the loop: each pass makes the model of another table.
export async function perPass(data: Data, names: string[]) {
  let item;
  for (const name of names) {
    const M = dynamoose.model(name, schema);
    if (name === names[0]) item = new M(data);
    await item!.delete();
  }
}
