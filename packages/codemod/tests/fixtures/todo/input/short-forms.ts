import dynamoose, {logger, transaction} from '@acme/dynamoose';
import {createOrderModel} from '#models';

// The only uses of an import that stays.
export const tools = {logger};
// An export takes a name, not orm.transaction.
export {transaction};

export const ShortModel = createOrderModel();
ShortModel.methods.set('logger', logger);

export const EarlyModel = createOrderModel();
export const early = {EarlyModel};
EarlyModel.methods.set('one', () => 1);

const sharedSchema = new dynamoose.Schema({id: String});
export const SharedModel = dynamoose.model('shared', sharedSchema);
export const schemas = {sharedSchema};
