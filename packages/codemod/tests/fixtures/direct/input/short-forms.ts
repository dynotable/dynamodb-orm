// A use in {x} or export {x} is the import's only use here: it must be rewritten, and the key or export name stay.
import dynamoose, {Condition as Where, transaction} from '@acme/dynamoose';
import type {QueryResponse as Page} from '@acme/dynamoose/dist/ItemRetriever';
import {createOrderModel} from '#models';

export const helpers = {Where, transaction};
export {Where};
// An export takes a name, so it gets the function, not orm.transaction.
export {transaction as tx};
export type {Page};

const ShortModel = createOrderModel();
// An export reads nothing yet, so the methods can still move.
export {ShortModel};
ShortModel.methods.set('self', () => ({ShortModel}));
// `this` has no type in a parameter's default.
ShortModel.methods.set('byDefault', (id: string, deps = {ShortModel}) => deps.ShortModel.get(id));

const noteSchema = new dynamoose.Schema({id: String});
export const NoteModel = dynamoose.model('note', noteSchema);
export {noteSchema};
