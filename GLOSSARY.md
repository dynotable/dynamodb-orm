# Glossary

Domain terms that code, docs and reviews use with one meaning.

## Codemod

- **Item provenance**: where an item of the code being migrated comes from, and so which table it belongs to.
  `packages/codemod/src/transforms/provenance.ts` answers it. _Avoid_: item source.
- **Origin**: what made or read one value an item can hold: `new M(…)` makes a **new** value; `M.get`, a query, a
  scan or `batchGet` gives a **read** value.
- **Proven model**: the one model `M` that every origin of an item names, by the rule in `provenTable`. Only a call
  on an item with a proven model is rewritten to name `M` (`M.create(x, …)`, `M.delete(x)`,
  `M.withDefaults(x)`, `spyOn(M, 'create')`); every other call gets a TODO. _Avoid_: assigned model, guessed model.
- **TODO**: the `TODO(dynotable-orm-codemod)` comment the codemod leaves where it cannot prove a rewrite safe.
