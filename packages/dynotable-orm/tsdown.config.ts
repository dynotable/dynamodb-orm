import {defineConfig} from 'tsdown';

export default defineConfig({
  entry: {index: 'src/index.ts', 'zod/index': 'src/zod/index.ts'},
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  // `exports` names .js and .d.ts files.
  fixedExtension: false
});
