import dynamoose, {logger, transaction} from '@acme/dynamoose';
import {createOrderModel} from '#models';

// The only uses of an import that stays.
// TODO(dynotable-orm-codemod): unknown dynamoose use: dynamoose.logger
export const tools = {logger};
// An export takes a name, not orm.transaction.
// TODO(dynotable-orm-codemod): unknown dynamoose use: dynamoose.transaction
export {transaction};

export const ShortModel = createOrderModel().extend({
  // TODO(dynotable-orm-codemod): unknown dynamoose use: dynamoose.logger
  logger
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
