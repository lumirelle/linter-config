# Configuration

## Installation

`@lumirelle/code-style` requires both `oxlint >=1.98.0` and `oxfmt >=0.64.0` as peer
dependencies, even if you use only one factory:

```sh
nub add -D @lumirelle/code-style oxlint@^1.98.0 oxfmt
# Or use pnpm
pnpm add -D @lumirelle/code-style oxlint@^1.98.0 oxfmt
# Or use npm
npm install -D @lumirelle/code-style oxlint@^1.98.0 oxfmt
```

If you want [type-aware linting](./type-aware.md), also install `tsrs` (recommended) or
`oxlint-tsgolint`.

## Root Entry and Factory

Import `oxlint` and `oxfmt` by name from the package root.
Call it without arguments to use the defaults:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint()
```

`oxlint(options?, ...userConfigs)` returns a thenable [Composer](#composition). The factory
applies `options` to the built-in blocks, then appends `userConfigs` in the order you pass
them. You can pass native Oxlint configs, nested arrays, falsy values, or promises.

You can also import these types from the package root: `BlockName`, `Composer`, `ConfigInput`,
`JsxOptions`, `ModuleOptions`, `OxlintOptions`, `RuleConfig`, `Rules`, `TargetOptions`, and
`TypeScriptOptions`. The package doesn't re-export helpers from `oxlint-flat-config` or
`@oxlint-flat-config/composer`.

## Formatting

Create `oxfmt.config.ts` alongside `oxlint.config.ts`. The `oxfmt` factory accepts `OxfmtOptions`
and returns a native `OxfmtConfig` synchronously. Both types are available from the package root.

```ts
// oxfmt.config.ts
import { oxfmt } from '@lumirelle/code-style'

export default oxfmt({
  printWidth: 100,
  sortImports: { newlinesBetween: true },
  ignorePatterns: ['generated/**'],
})
```

By default, `oxfmt()` uses a print width of 120, omits semicolons, prefers single quotes,
places wrapped operators at the start of the line, and sorts Tailwind CSS classes.
It sorts imports within blank-line partitions (`partitionByNewline: true`) without adding
blank lines between groups (`newlinesBetween: false`). The example changes the spacing
while keeping the partitions. Set `sortImports` to `true` for Oxfmt's own sorting defaults
or `false` to disable sorting.

Arrays replace the corresponding settings, except for `ignorePatterns`. Like Oxlint's `ignores`,
an array appends to the shared exclusions and a callback replaces them. Use
`oxfmt({ ignorePatterns: () => [] })` to clear the shared list. Oxfmt still applies its own ignores.

## Activation and Detection

The factory looks for the nearest `package.json` starting in the directory that contains the
calling config. It checks only `dependencies` and `devDependencies`. A package installed
elsewhere in the workspace doesn't count unless that `package.json` lists it.

| Rules                       | Option       | When the Factory Enables the Rules                                     |
| --------------------------- | ------------ | ---------------------------------------------------------------------- |
| JavaScript                  | `javascript` | Always                                                                 |
| TypeScript                  | `typescript` | When `package.json` lists `typescript` or `@typescript/native-preview` |
| React and React performance | `react`      | When `package.json` lists `react` or `react-dom`                       |
| Next.js                     | `nextjs`     | When `package.json` lists `next`                                       |
| Vue                         | `vue`        | When `package.json` lists `vue`                                        |
| JSX accessibility           | `jsx`        | When either React or Vue is enabled                                    |
| Node.js                     | `node`       | By default, unless you set `node: false`                               |
| Jest                        | `jest`       | When `package.json` lists `jest`                                       |
| Vitest                      | `vitest`     | When `package.json` lists `vitest`                                     |

If the factory can't find a `package.json`, it enables only JavaScript and Node.js rules by
default. A `tsconfig.json` file or a type-aware backend doesn't enable TypeScript rules.

Each nested config detects dependencies independently. The factory looks for the calling config
in the call stack, so changing your working directory doesn't change which `package.json` a
given config uses. See [Scripts and Wrappers](./usage.md#scripts-and-wrappers) if you call
`oxlint()` from a helper.

## Explicit Toggles

Explicit options take precedence over detection. Set an option to `true` or pass an options
object to enable the corresponding rules. Set it to `false` to disable them.

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  typescript: { overrides: { 'typescript/no-explicit-any': 'warn' } },
  react: false,
  node: false,
  jsx: { a11y: { files: ['apps/web/**/*.tsx'] } },
})
```

This config enables TypeScript rules even if the project doesn't list `typescript`. It disables
React and Node.js rules but still checks JSX accessibility in `apps/web/**/*.tsx`.

- `javascript` accepts only an object with `overrides`. You can't disable JavaScript rules
  as a group.
- `node` accepts a boolean or `ModuleOptions` with `overrides`. Setting `node: false` leaves
  browser and Node.js globals available.
- `typescript` accepts a boolean or `TypeScriptOptions` with `overrides` and
  `overridesTypeAware`. JavaScript overrides don't carry over to TypeScript.
- `react`, `nextjs`, `vue`, `jest`, and `vitest` each accept a boolean or `TargetOptions`
  with `files` and `overrides`.
- `jsx` accepts a boolean or `JsxOptions`. Use `jsx.a11y` to pass a boolean or `TargetOptions`.
  Passing `true` or an option object enables accessibility rules unless `jsx.a11y` is `false`;
  both `jsx: false` and `jsx: { a11y: false }` disable them.

## Type-Aware Options

Set `typeAware: true` to enable type-aware linting. Add `typeCheck: true` if you also want
TypeScript compiler diagnostics. [Oxlint rejects either option in a nested config](https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect),
even if you set it to `false`.

For nested configs, use this package in the root config and set `typeAware` on the factory.
Oxlint must load the root config first. The root and nested configs need a compatible registry
protocol and a shared JavaScript context to select the same rules.
See [Type-Aware Linting](./type-aware.md) for backend setup and known limits.

## Scopes and File Replacement

The `files` option replaces the default scope for a set of rules. It also changes where the
factory applies the associated globals, overrides, and exceptions. Only `jsx.a11y`, `react`,
`nextjs`, `vue`, `jest`, and `vitest` accept `files`.

| Rules                       | Default file patterns                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| JSX accessibility and React | `**/*.{jsx,tsx}`                                                                                                   |
| Next.js                     | `**/*.{js,jsx,ts,tsx}`                                                                                             |
| Vue                         | `**/*.vue`                                                                                                         |
| Jest and Vitest             | JS/TS sources in `__tests__/` and files ending in `.test`, `.spec`, `.bench`, or `.benchmark` before the extension |

### Language and Module Rules

JavaScript rules apply to `.js`, `.jsx`, `.mjs`, and `.cjs` files. When TypeScript is enabled,
TypeScript rules apply to `.ts`, `.tsx`, `.mts`, `.cts`, `.vue`, `.svelte`, and `.astro` files.
Otherwise, those files use JavaScript rules. Node.js rules cover all of these extensions.

Changing `vue.files` limits Vue-specific checks without changing the language rules for `.vue`
files. When both Vue and TypeScript are enabled, `lumirelle/typescript/vue` disables
JavaScript-only rules such as `no-undef` in every `.vue` file. See [Components](./components.md)
for projects that use both languages.

Oxlint treats `.mjs` and `.mts` as ES modules and `.cjs` and `.cts` as CommonJS. For `.js`,
`.jsx`, `.ts`, and `.tsx` files, the factory selects CommonJS rules only if the nearest
`package.json` declares `"type": "commonjs"`. Otherwise, it selects ES module rules.

### Scripts, Command-Line Tools, and Configuration Files

The factory allows `console` calls and top-level `await` in JavaScript and TypeScript files
under any `scripts/` or `cli/` directory, and in files named `cli` with a source extension
such as `cli.js` or `cli.mts`. The same exceptions apply to `*.config.<ext>` and
`*.config.*.<ext>` files, including `vite.config.ts` and `vite.config.preview.mts`.
Scripts and configuration files can also infer local TypeScript function return types.
Exported functions still follow `typescript/explicit-module-boundary-types`.
A file named `scripts.ts` outside those directories follows the regular language rules.

Bin wrappers such as `bin/start.js` and `bin.ts` can import relative paths into `dist/` and
`node_modules/`. The native rules allow these paths by default.

### Declaration and CommonJS Files

Declaration files (`.d.ts`, `.d.mts`, `.d.cts`) skip `no-unused-vars` even when TypeScript
is disabled and the JavaScript baseline applies. `typescript/no-require-imports` only applies
to TypeScript ES modules, so `.js`, `.cjs`, and `.cts` files can use `require()`.

### Next.js Route Exports

The factory allows exports such as `metadata` and `revalidate` only in files that match all
three patterns: the React scope, the Next.js scope, and `**/app/**/{page,layout,route}.{jsx,tsx}`.
For example, `app/page.tsx` can export `metadata`, but `app/components/Card.tsx` still has to
follow `react/only-export-components`.

### Jest and Vitest

If you enable both runners, both sets of rules apply to the same test files by default.
To check each suite with its own runner, give each one a separate `files` pattern:

```ts
export default oxlint({
  jest: { files: ['tests/jest/**/*.test.js'] },
  vitest: { files: ['tests/vitest/**/*.test.js'] },
})
```

The factory allows nested callbacks, unused expressions such as property assertions,
top-level `await`, and inferred local TypeScript function return types in test files.
These exceptions apply to the default test patterns and any enabled runner's custom patterns.
Changing a runner's `files` keeps the exceptions on conventional test files.

## Ignores

Pass an array to extend the [default ignore list](https://github.com/antfu/eslint-config/blob/v9.5.1/src/globs.ts),
which the package adapts from `GLOB_EXCLUDE` in `@antfu/eslint-config` v9.5.1:

```ts
export default oxlint({ ignores: ['generated/**'] })
```

To replace the list, pass a callback. It receives a fresh copy of the defaults. This example
removes `**/dist` and keeps the other patterns:

```ts
export default oxlint({
  ignores: (originals) => originals.filter((pattern) => pattern !== '**/dist'),
})
```

Oxlint also reads `.gitignore` when it selects files. Removing a pattern from `ignores`
doesn't cancel a matching entry in `.gitignore`. See
[Oxlint's ignore file reference](https://oxc.rs/docs/guide/usage/linter/ignore-files.html#default-ignores).

## Override Precedence

When two settings change the same rule, the factory applies them in this order:

1. The factory starts with the built-in rules and file-specific exceptions.
2. It applies `overrides[block]` using the short block name, such as `typescript` or `jsx`.
3. It applies `<block>.overrides`. For JSX accessibility, use `jsx.a11y.overrides`.
4. It applies `typescript.overridesTypeAware` after the other TypeScript overrides.
5. It appends any extra configs you pass to `oxlint()`.

You can then use the Composer to edit or reorder the blocks. An override alone doesn't enable
a disabled block.

In this example, `typescript.overrides` takes precedence over `overrides.typescript`, so
`typescript/no-explicit-any` reports a warning:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  overrides: {
    javascript: { 'no-alert': 'error' },
    typescript: { 'typescript/no-explicit-any': 'off' },
    jsx: { 'jsx-a11y/alt-text': 'error' },
  },
  javascript: { overrides: { 'no-console': 'warn' } },
  typescript: {
    overrides: { 'typescript/no-explicit-any': 'warn' },
    overridesTypeAware: { 'typescript/no-floating-promises': 'error' },
  },
  react: {
    files: ['apps/web/**/*.tsx'],
    overrides: { 'react/rules-of-hooks': 'error' },
  },
})
```

## Named Blocks

Use the full block name when you call a Composer method:

| Settings                                | Block names                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| Project defaults                        | `lumirelle/ignores`, `lumirelle/base`, `lumirelle/type-aware`                         |
| JavaScript                              | `lumirelle/javascript`, `lumirelle/javascript/esm`                                    |
| TypeScript                              | `lumirelle/typescript`, `lumirelle/typescript/esm`, `lumirelle/typescript/vue`        |
| Scripts                                 | `lumirelle/javascript/scripts`, `lumirelle/typescript/scripts`                        |
| CLI                                     | `lumirelle/javascript/cli`, `lumirelle/typescript/cli`                                |
| Configuration files                     | `lumirelle/javascript/config`, `lumirelle/typescript/config`                          |
| Declaration files (JavaScript fallback) | `lumirelle/javascript/declarations`                                                   |
| Node.js                                 | `lumirelle/node`, `lumirelle/node/commonjs`                                           |
| JSX accessibility                       | `lumirelle/jsx-a11y`                                                                  |
| React and Next.js                       | `lumirelle/react`, `lumirelle/nextjs`, `lumirelle/react/routes`                       |
| Vue                                     | `lumirelle/vue`                                                                       |
| Tests                                   | `lumirelle/tests`, `lumirelle/typescript/tests`, `lumirelle/jest`, `lumirelle/vitest` |

The factory includes `lumirelle/type-aware` only when you explicitly set `typeAware` or
`typeCheck`, including when you set either option to `false`.

## Composition

Use `.override()` to edit an existing block and `.append()` to add a new one. This example
changes a TypeScript rule and allows `console` calls in `legacy/`:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  ignores: ['generated/**'],
  overrides: { typescript: { 'typescript/strict-boolean-expressions': 'off' } },
})
  .override('lumirelle/typescript', { rules: { 'typescript/no-explicit-any': 'warn' } })
  .append({
    name: 'project/scoped',
    files: ['legacy/**'],
    rules: { 'no-console': 'off' },
  })
```

The [Composer](https://github.com/liangmiQwQ/oxlint-flat-config/tree/main/packages/composer)
also supports `prepend`, `insertBefore`, `insertAfter`, `replace`, `remove`, `overrideRules`,
and `removeRules`. Composer edits don't change the `typeAware` setting that the factory
records for nested configs.
