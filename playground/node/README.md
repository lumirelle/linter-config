# Node.js

The factory enables Node.js rules by default. [`src/cli.js`](./src/cli.js) calls the helper
in [`src/format.js`](./src/format.js), which imports `join` from `node:path`.

The factory also enables Jest rules for [`src/format.test.js`](./src/format.test.js) because
`package.json` lists `jest` as a direct dependency. The [config](./oxlint.config.ts) needs
no explicit options.

## Running the Example

From the repository root, lint the project and run the Jest suite:

```sh
mise run play node
cd playground/node && nub exec jest
```

The [test fixture](../../test/fixtures/stacks/node-jest) shows how Oxlint reports a Node.js
rule violation and a skipped Jest test.
