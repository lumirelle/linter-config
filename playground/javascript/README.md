# `javascript` Stack Example

A vanilla JavaScript consumer of the public native Oxlint configuration.

- The root manifest declares `"type": "module"`, so `src/index.js` and `src/format.js` use ESM
  rules. `src/constants.mjs` is explicit ESM and `src/legacy.cjs` is explicit CommonJS.
- `commonjs/package.json` declares `"type": "commonjs"` and ships a nested `oxlint.config.mts`.
  Detection reads that nearest manifest, so `commonjs/src/index.js` uses CommonJS-only Node rules
  instead of the ESM selection.

Run the clean example from the repository root after building the package:

```sh
mise run play:stacks javascript
```

The separate diagnostic fixture under `test/fixtures/stacks/javascript-module`
exercises ESM and CommonJS violations against the same public configuration.
