import {model} from 'dynotable-orm';
import {z} from 'zod';

// A model() call that converts proves the table of its items: their writes become calls on the model.
const pinSchema = z.object({
  id: z.string()
});
const pinOptions = {hashKey: 'id'} as const;
const Pin = model('Pin', pinSchema, pinOptions);

export async function writePin() {
  const pin = new Pin({id: 'a'});
  await Pin.withDefaults(pin);
  await Pin.create(pin, {overwrite: true});
  await Pin.delete(pin);
}
