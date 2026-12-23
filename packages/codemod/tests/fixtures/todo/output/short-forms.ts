import dynamoose, {model as dynamooseModel2, logger, Schema} from '@acme/dynamoose';
import {model} from 'dynotable-orm';
import {z} from 'zod';
import {createOrderModel} from '#models';

// The only uses of an import that stays.
// TODO(dynotable-orm-codemod): unknown dynamoose use: dynamoose.logger
export const tools = {logger};
// The first model() converts and the second does not: the dynamoose import that stays takes a
// name that is nowhere in the file.
export const PlainModel = model('plain', z.object({
  id: z.string()
}), {hashKey: 'id'});
// TODO(dynotable-orm-codemod): model(): 'at' has a set modifier, which has no dynotable-orm equivalent
export const SetModel = dynamooseModel2('set', new Schema({id: String, at: {type: String, set: (v) => v}}));
// TODO(dynotable-orm-codemod): dynamoose.model: define the model with model(name, schema, options)
export const factories = (dynamooseModel: unknown) => ({dynamooseModel, model: dynamooseModel2});

export const ShortModel = createOrderModel().extend({
  // TODO(dynotable-orm-codemod): unknown dynamoose use: dynamoose.logger
  logger,
  // TODO(dynotable-orm-codemod): dynamoose.model: define the model with model(name, schema, options)
  make: dynamooseModel2
});

export const EarlyModel = createOrderModel();
export const early = {EarlyModel};
// TODO(dynotable-orm-codemod): methods.set: EarlyModel is read at module load before this call, so the methods cannot move to its declaration
EarlyModel.methods.set('one', () => 1);

// TODO(dynotable-orm-codemod): new Schema(): sharedSchema is used other than as model()'s schema: sharedSchema
const sharedSchema = new dynamoose.Schema({id: String});
// TODO(dynotable-orm-codemod): model(): its schema does not convert
export const SharedModel = dynamoose.model('shared', sharedSchema);
export const schemas = {sharedSchema};
