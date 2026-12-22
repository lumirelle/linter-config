# `node` Stack Example

A Node.js script consumer of the public native Oxlint configuration with a Jest test suite.

- Node rules apply by default across the scripts. `src/cli.js` is an executable-style script and
  `src/format.js` uses a Node builtin with the `node:` protocol.
- The manifest declares `jest` directly, so the Jest runner block is detected without a Vitest
  dependency. `src/format.test.js` carries the Jest suite.

Run the clean example and its Jest suite from the repository root after building the package:

```sh
mise run play:stacks node
cd playground/node && nub exec jest
```

The separate diagnostic fixture under `test/fixtures/stacks/node-jest` exercises a
Node rule violation and a Jest disabled-test diagnostic against the same public configuration.
