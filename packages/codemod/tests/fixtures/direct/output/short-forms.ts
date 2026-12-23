// A use in {x} or export {x} is the import's only use here: it must be rewritten, and the key or export name stay.
import {Condition, model, orm, type QueryResponse} from 'dynotable-orm';
import {z} from 'zod';
import {createOrderModel} from '#models';

export const helpers = {Where: Condition, transaction: orm.transaction};
export {Condition as Where};
export type {QueryResponse as Page};

type Own = ReturnType<typeof createOrderModel>;
const ShortModel = createOrderModel().extend({
  self() {
    return ({ShortModel: this});
  }
});
// An export reads nothing yet, so the methods can still move.
export {ShortModel};
// The cast goes, and the type it named is still exported.
export type {Own};

const noteSchema = z.object({
  id: z.string()
});
const noteOptions = {hashKey: 'id'} as const;
export const NoteModel = model('note', noteSchema, noteOptions);
export {noteSchema};
