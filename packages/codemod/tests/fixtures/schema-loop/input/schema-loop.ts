import dynamoose from '@acme/dynamoose';

declare const vi: {spyOn(target: object, member: string): unknown};

// A schema declared in a for initializer has no variable statement to hold its options.
for (const schema = new dynamoose.Schema({id: {type: String, hashKey: true}}); ; ) {
  void schema;
  break;
}

// The model() call of that schema stays a dynamoose model, so it proves no table for its items.
export async function unconverted() {
  for (const schema = new dynamoose.Schema({id: {type: String, hashKey: true}}); ; ) {
    const Cat = dynamoose.model('Cat', schema);
    const c = new Cat({id: 'a'});
    await c.withDefaults();
    await c.delete();
    await c.save();
    vi.spyOn(c, 'save');
    vi.spyOn(Cat.prototype, 'withDefaults');
    break;
  }
}
