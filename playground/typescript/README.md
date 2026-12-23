# TypeScript

The factory enables TypeScript rules because `package.json` lists `typescript` as a direct
dependency. These rules apply to all `.ts` files under `src/`, including
[`src/types.d.ts`](./src/types.d.ts) and the Vitest tests.

The [root config](./oxlint.config.ts) sets `typeAware: true`. Oxlint uses `tsrs` and the
project's [`tsconfig.json`](./tsconfig.json) to check how the code uses types. For example,
it can detect a promise that the caller neither awaits nor handles.

This example leaves compiler diagnostics off. To report TypeScript compiler errors during
the same run, add `typeCheck: true` to the root config.

## Running the Example

From the repository root, run:

```sh
mise run play typescript
```

The [test fixture](../../test/fixtures/stacks/typescript-semantic) includes a declaration
file violation, an unhandled promise, and a `throw` statement that throws a literal.
