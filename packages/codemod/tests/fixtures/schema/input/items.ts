import dynamoose from '@acme/dynamoose';

// A model() call that converts proves the table of its items: their writes become calls on the model.
const pinSchema = new dynamoose.Schema({id: {type: String, hashKey: true}});
const Pin = dynamoose.model('Pin', pinSchema);

export async function writePin() {
  const pin = new Pin({id: 'a'});
  await pin.withDefaults();
  await pin.save();
  await pin.delete();
}
