import {createOrderModel} from '#models';

declare global {
  namespace JSX {
    interface IntrinsicElements {
      p: {children?: unknown};
    }
  }
}

export const PageModel = createOrderModel().extend({
  // Read as plain TypeScript, the apostrophe starts a string and hides the template.
  page() {
    return (
    <p>
      <p>it's {`a
  b`}</p>
    </p>
  );
  }
});
