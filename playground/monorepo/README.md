# Monorepo

This workspace uses Jest and Vitest in different packages. The [root config](./oxlint.config.ts)
enables type-aware linting for the workspace, while each package selects its own test runner.

## How Each Package Selects Its Rules

The root `package.json` lists both runners. To keep their rules separate, the root config
limits Jest to `tests/jest/**/*.test.js` and Vitest to `tests/vitest/**/*.test.js`.

Each nested config calls `oxlint()` without options. The factory reads the nearest
`package.json` for each package:

- [`packages/core`](./packages/core/package.json) lists `typescript` and `vitest`, so the
  factory enables TypeScript and Vitest rules.
- [`packages/cli`](./packages/cli/package.json) lists `typescript` and `jest`, so the
  factory enables TypeScript and Jest rules.

## Running the Example

From the repository root, run:

```sh
mise run play monorepo
```

Before linting, mise runs tsdown for the core package and then the CLI. Both packages use
`isolatedDeclarations` so Oxc can generate declarations. The CLI imports `@lumirelle/example-monorepo-core`
through its package exports. If `packages/core/dist/index.d.mts` is missing, the type-aware
backend may report `typescript/TS2307` because it can't resolve the imported types.

To build the packages or run all four test suites from the repository root:

```sh
mise run //playground/monorepo:build
mise run //playground/monorepo:test
```

Each package tests its own source directly. The CLI imports core through its package
exports, so mise builds only core before running the CLI tests. To run just one suite:

```sh
mise run //playground/monorepo:test:jest
mise run //playground/monorepo:test:vitest
mise run //playground/monorepo/packages/core:test
mise run //playground/monorepo/packages/cli:test
```

## Choosing Where to Run Oxlint

Run `oxlint .` from `playground/monorepo` to load the root config before the nested configs.
Both packages can then use the root `typeAware` setting to select rules.

If you run `oxlint .` from `packages/core` or `packages/cli` in a fresh process, Oxlint may
load only that package's config. The root setting is then unavailable. To apply a single
config to every file instead, pass `-c oxlint.config.ts` from the workspace root.

The [test fixture](../../test/fixtures/stacks/monorepo-split) shows which runner reports
each violation.
