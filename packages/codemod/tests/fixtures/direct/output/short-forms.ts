// A use in {x} or export {x} is the import's only use here: it must be rewritten, and the key or export name stay.
import {Condition, model, orm, type QueryResponse, transaction} from 'dynotable-orm';
import {z} from 'zod';
import {createOrderModel} from '#models';

export const helpers = {Where: Condition, transaction: orm.transaction};
export {Condition as Where};
// An export takes a name, so it gets the function, not orm.transaction.
export {transaction as tx};
export type {QueryResponse as Page};

const ShortModel = createOrderModel().extend({
  self() {
    return ({ShortModel: this});
  },
  // `this` has no type in a parameter's default.
  byDefault(id: string, deps = {ShortModel}) {
    return deps.ShortModel.get(id);
  }
});
// An export reads nothing yet, so the methods can still move.
export {ShortModel};

const noteSchema = z.object({
  id: z.string()
});
const noteOptions = {hashKey: 'id'} as const;
export const NoteModel = model('note', noteSchema, noteOptions);
export {noteSchema};
