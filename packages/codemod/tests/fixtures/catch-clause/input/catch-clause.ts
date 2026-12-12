import {type Order} from '#models';

// A catch clause's variable has no declaration list.
export async function caught() {
  try {
    void 0;
  } catch (e) {
    await (e as Order).delete();
    await (e as Order).save();
  }
}
