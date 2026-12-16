import dynamoose from '@acme/dynamoose';

declare const vi: {spyOn(target: object, member: string): unknown};

// A schema declared in a for initializer has no variable statement to hold its options.
// TODO(dynotable-orm-codemod): new Schema(): a schema declared in a for statement does not convert: declare it in a const statement
for (const schema = new dynamoose.Schema({id: {type: String, hashKey: true}}); ; ) {
  void schema;
  break;
}

// The model() call of that schema stays a dynamoose model, so it proves no table for its items.
export async function unconverted() {
  // TODO(dynotable-orm-codemod): new Schema(): a schema declared in a for statement does not convert: declare it in a const statement
  for (const schema = new dynamoose.Schema({id: {type: String, hashKey: true}}); ; ) {
    // TODO(dynotable-orm-codemod): model(): a schema declared in a for statement does not convert: declare it in a const statement
    const Cat = dynamoose.model('Cat', schema);
    const c = new Cat({id: 'a'});
    // TODO(dynotable-orm-codemod): withDefaults(): only x.withDefaults() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.withDefaults(x)
    await c.withDefaults();
    // TODO(dynotable-orm-codemod): delete(): only x.delete() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.delete(x)
    await c.delete();
    // TODO(dynotable-orm-codemod): save(): only x.save() on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to M.create(x, {overwrite: true}), plus keepCreatedAt: true for an item that was read
    await c.save();
    // TODO(dynotable-orm-codemod): spyOn(x, 'save'): only a spy on an item that its declaration and each plain x = … of the same function make with new M(…), read with M.get, or take by [0], a [x] pattern or for…of from M.batchGet or M.query/scan … .exec(), with one model M: an import, or a const in a block that holds the item, set to one or to a dynamoose model(…) call this run converts, and M not changed in this file, is converted, to spyOn(M, 'create')
    vi.spyOn(c, 'save');
    // TODO(dynotable-orm-codemod): spyOn(M.prototype, 'withDefaults'): only a model that is an import, or a const set to one or to a dynamoose model(…) call this run converts, and not changed in this file, is converted, to spyOn(M, 'withDefaults')
    vi.spyOn(Cat.prototype, 'withDefaults');
    break;
  }
}
