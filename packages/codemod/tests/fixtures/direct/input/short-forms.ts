// A use in {x} or export {x} is the import's only use here: it must be rewritten, and the key or export name stay.
import dynamoose, {Condition as Where, transaction} from '@acme/dynamoose';
import type {QueryResponse as Page} from '@acme/dynamoose/dist/ItemRetriever';
import {createOrderModel} from '#models';

export const helpers = {Where, transaction};
export {Where};
export type {Page};

type Own = ReturnType<typeof createOrderModel>;
const ShortModel: Own = createOrderModel();
// An export reads nothing yet, so the methods can still move.
export {ShortModel};
ShortModel.methods.set('self', () => ({ShortModel}));
// The cast goes, and the type it named is still exported.
export type {Own};

const noteSchema = new dynamoose.Schema({id: String});
export const NoteModel = dynamoose.model('note', noteSchema);
export {noteSchema};
