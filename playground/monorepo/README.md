# `monorepo` Stack Example

A private workspace consumer of the public native Oxlint configuration with independent package
detection, nested configurations and a mixed Jest/Vitest runner split.

## Workspace Layout

- The root `package.json` declares the workspace and both `jest` and `vitest`. The root
  `oxlint.config.ts` sets root-only `typeAware: true` and explicitly splits the runner scopes:
  `tests/jest/**/*.test.js` receives only Jest rules and `tests/vitest/**/*.test.js` receives only
  Vitest rules.
- `packages/core` is a TypeScript library with a Vitest suite. Its nearest manifest declares
  `typescript` and `vitest`, not `jest`, and its nested `oxlint.config.ts` calls the public factory
  without root-only options.
- `packages/cli` is a TypeScript package with a Jest suite that imports the built
  `@lumirelle/example-monorepo-core` package. Its nearest manifest declares `typescript` and `jest`,
  not `vitest`, so detection is independent of both the workspace root and its sibling.

## Build Prerequisites

Packages import each other through package names whose `exports` point at built declaration and
runtime files under `dist/`. Run the workspace declaration build before semantic linting so
`packages/cli/src/index.ts` resolves `@lumirelle/example-monorepo-core` declarations:

```sh
cd playground/monorepo
nub run build
nub run test
```

`packages/core` runs its Vitest suite from source. `packages/cli` runs its Jest suite against the
built `dist/index.js` entry, so the declaration and runtime build must run first.

Without `dist/index.d.ts` in `packages/core`, type-aware linting can report `typescript/TS2307`
instead of resolving the imported types. This example's `mise.toml` build task builds the
declarations, and the repository `mise run build` runs it before `mise run play:stacks` consumes the
example.

## Root versus Child Invocation

Run the clean example from the repository root after building the package and declarations:

```sh
mise run play:stacks monorepo
```

From `playground/monorepo`, `oxlint .` evaluates the root config first and then discovers each nested
config, sharing the root `typeAware` selection with those nested factory calls. From
`packages/core` or `packages/cli`, `oxlint .` uses only the nearest nested config and its nearest
manifest, with no implicit parent merge; a fresh child process does not see the root semantic record
unless the root config also evaluates in that process. Passing an explicit config with `-c` disables
nested configuration lookup.

The separate diagnostic fixture under `test/fixtures/stacks/monorepo-split`
exercises the root runner split, nested per-package detection and per-package runner rules.
