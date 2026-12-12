# dynotable-orm-codemod

Migrates dynamoose code and schemas to [dynotable-orm](https://www.npmjs.com/package/dynotable-orm). A TODO
comment marks each change you need to make by hand.

```sh
npm install --save-dev dynotable-orm-codemod
npx dynotable-orm-codemod tsconfig.json --dry-run   # lists the files it would change
npx dynotable-orm-codemod tsconfig.json
```

Keep `dynamoose` installed while the codemod runs. It exits with 0 when no TODOs remain, 1 when at least
one TODO remains, and 2 for an invalid command line. Run the project's formatter after the codemod.

To run the migration from a script, call the exported function.

```text
import {migrate} from 'dynotable-orm-codemod';

const {changed, todos, sdkImports} = await migrate({tsconfig: 'tsconfig.json', sources: ['@acme/db'], dryRun: true});
```

`changed` holds each file's path and new text, `todos` each TODO left (`file`, `line`, `message`), and
`sdkImports` each direct DynamoDB SDK import, with the dynotable-orm API that replaces it when one is known.
`target` sets the module the rewritten code imports from, and `zod` the module the converted schemas import
Zod from (`--zod`).

- [The codemod, `--source`, `--target` and `--zod`](https://github.com/dynotable/dynamodb-orm/blob/main/docs/migration-from-dynamoose.md#the-codemod)
- [README](https://github.com/dynotable/dynamodb-orm#readme)

MIT © DynoTable
