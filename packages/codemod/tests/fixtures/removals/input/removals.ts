import {Item} from '@acme/dynamoose/dist/Item';
OrderModel.table();
import {OrderModel} from '#models';

// The removal of the import above takes the line break after it, which the table() call's removal starts with.
export class Payment extends Item {
  id!: string;
}
export const orders = OrderModel;
