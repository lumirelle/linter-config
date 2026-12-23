# JavaScript

Compare [`src/index.js`](./src/index.js) with
[`commonjs/src/index.js`](./commonjs/src/index.js). Both files have the same extension,
but the factory selects different module rules for each one.

The root `package.json` declares `"type": "module"`, so `src/index.js` and `src/format.js`
use ES module rules. The nested config in `commonjs/` reads its own
[`package.json`](./commonjs/package.json), which declares `"type": "commonjs"`. As a result,
`commonjs/src/index.js` uses CommonJS rules.

Explicit extensions take precedence in either package. `src/constants.mjs` always uses ES
module rules, and `src/legacy.cjs` always uses CommonJS rules.

## Running the Example

From the repository root, run:

```sh
mise run play javascript
```

The [test fixture](../../test/fixtures/stacks/javascript-module) shows violations of both
sets of rules.
