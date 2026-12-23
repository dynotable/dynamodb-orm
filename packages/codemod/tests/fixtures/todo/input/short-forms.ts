import dynamoose, {logger, model, Schema} from '@acme/dynamoose';
import {createOrderModel} from '#models';

// The only uses of an import that stays.
export const tools = {logger};
// The first model() converts and the second does not: the dynamoose import that stays takes another name.
export const PlainModel = model('plain', new Schema({id: String}));
export const SetModel = model('set', new Schema({id: String, at: {type: String, set: (v) => v}}));
export const factories = {model};

export const ShortModel = createOrderModel();
ShortModel.methods.set('logger', logger);

export const EarlyModel = createOrderModel();
export const early = {EarlyModel};
EarlyModel.methods.set('one', () => 1);

const sharedSchema = new dynamoose.Schema({id: String});
export const SharedModel = dynamoose.model('shared', sharedSchema);
export const schemas = {sharedSchema};
