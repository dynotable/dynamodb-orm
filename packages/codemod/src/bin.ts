#!/usr/bin/env node
import {main} from './cli.js';

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  // Exit 1 means a TODO is left, so a crash (for example a missing tsconfig) needs its own code.
  (e: unknown) => {
    console.error(e);
    process.exitCode = 3;
  }
);
