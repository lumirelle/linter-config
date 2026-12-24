# Migrating from `@lumirelle/tsconfig`

The standalone `@lumirelle/tsconfig` package has been merged into `@lumirelle/code-style`, which is
the single entry point for TypeScript configs. There is no compatibility layer or codemod, so update
your dependency and `extends` paths together.

## Dependency Changes

Replace `@lumirelle/tsconfig` with `@lumirelle/code-style`:

```sh
nub remove -D @lumirelle/tsconfig
nub add -D @lumirelle/code-style
```

If you use pnpm, run `pnpm remove` and `pnpm add` with the same package names. For npm, use
`npm uninstall` and `npm install`.

## Extends Paths

Replace the old subpath in each `extends` field with the new one:

| Previous                    | How to Migrate                |
| --------------------------- | ----------------------------- |
| `@lumirelle/tsconfig/ts`    | `@lumirelle/code-style/ts`    |
| `@lumirelle/tsconfig/vue`   | `@lumirelle/code-style/vue`   |
| `@lumirelle/tsconfig/react` | `@lumirelle/code-style/react` |

Keep the rest of each `tsconfig.json`, such as `compilerOptions`, `include`, `exclude` and project
references. No other changes are required.

See the [TypeScript Config](./typescript.md) guide for details about each shared config and the
available examples.
