# `typescript` Stack Example

A TypeScript library consumer of the public native Oxlint configuration with declarations and
semantic checks.

- The manifest declares `typescript`, so the typed baseline applies to `src/**/*.ts`, including the
  `src/types.d.ts` declaration file and the Vitest test file.
- `oxlint.config.ts` sets the root-only `typeAware: true` option and `tsrs` is installed as the
  semantic backend. `tsconfig.json` provides the project used for type resolution.
- Compiler diagnostics are opt-in separately with `typeCheck: true`; this example uses semantic rule
  diagnostics without enabling compiler diagnostics.

Run the clean example from the repository root after building the package:

```sh
mise run play:stacks typescript
```

The separate diagnostic fixture under `test/fixtures/stacks/typescript-semantic`
exercises a declaration-file violation and semantic floating-promise and literal-throw diagnostics
against the same public configuration.
