# Configuration

## Installation

`@lumirelle/code-style` requires both `oxlint >=1.98.0` and `oxfmt >=0.64.0` as peer
dependencies:

```sh
nub add -D @lumirelle/code-style oxlint oxfmt
# Or use pnpm
pnpm add -D @lumirelle/code-style oxlint oxfmt
# Or use npm
npm install -D @lumirelle/code-style oxlint oxfmt
```

If you want [type-aware linting](./type-aware.md), you should also install `tsrs` (recommended) or
`oxlint-tsgolint`.

```sh
nub add -D tsrs
# Or use pnpm
pnpm add -D tsrs
# Or use npm
npm install -D tsrs
```

## Root Entry and Factory

This package exports two config factory functions, you can import `oxlint` and `oxfmt` by name from the package root, then call them without arguments to use the defaults:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint()
```

```ts
// oxfmt.config.ts
import { oxfmt } from '@lumirelle/code-style'

export default oxfmt()
```

`oxlint(options?, ...userConfigs)` returns a thenable [Composer](#composition). The factory
applies `options` to the built-in blocks, then appends `userConfigs` in the order you pass
them. You can pass native Oxlint configs, nested arrays, falsy values, or promises.

You can also import these oxlint-related types from the package root: `BlockName`, `Composer`, `ConfigInput`,
`JsxOptions`, `ModuleOptions`, `OxlintOptions`, `RuleConfig`, `Rules`, `TargetOptions`, and
`TypeScriptOptions`. The package doesn't re-export helpers from `oxlint-flat-config` or
`@oxlint-flat-config/composer`.

`oxfmt(options?)` is just a wrapper with some default options setup for `defineConfig` of `oxfmt`.

You can also import these oxfmt-related types from the package root: `OxfmtOptions`.

## Oxlint Specific Configuration

### Activation and Detection

The factory looks for the nearest `package.json` starting in the directory that contains the
calling config. It checks both `dependencies` and `devDependencies`.

| Rules                       | Option       | When the Factory Enables the Rules                                     |
| --------------------------- | ------------ | ---------------------------------------------------------------------- |
| JavaScript                  | `javascript` | Always                                                                 |
| TypeScript                  | `typescript` | When `package.json` lists `typescript` or `@typescript/native-preview` |
| React and React performance | `react`      | When `package.json` lists `react` or `react-dom`                       |
| Next.js                     | `nextjs`     | When `package.json` lists `next`                                       |
| Vue                         | `vue`        | When `package.json` lists `vue`                                        |
| JSX                         | `jsx`        | When either React or Vue is enabled                                    |
| JSX accessibility           | `jsx.a11y`   | When JSX is enabled                                                    |
| Node.js                     | `node`       | By default, unless you set `node: false`                               |
| Jest                        | `jest`       | When `package.json` lists `jest`                                       |
| Vitest                      | `vitest`     | When `package.json` lists `vitest`                                     |

If the factory can't find a `package.json`, it enables only JavaScript and Node.js rules by
default.

Each nested config detects dependencies independently. The factory looks for the calling config
in the call stack, so changing your working directory doesn't change which `package.json` a
given config uses. See [Scripts and Wrappers](./usage.md#scripts-and-wrappers) if you call
`oxlint()` from a helper.

### Explicit Toggles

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

Above example config enables TypeScript rules even if the project doesn't list `typescript`. It disables
React and Node.js rules but still checks JSX accessibility in `apps/web/**/*.tsx`.

- `type` accepts `'lib'` (default) or `'app'`. In app projects, `typescript/explicit-function-return-type` and
  `typescript/explicit-module-boundary-types` are disabled by default. Explicit overrides can re-enable them.
- `javascript` accepts only an object with `overrides`. You can't disable JavaScript rules
  as a group.
- `node` accepts a boolean or `ModuleOptions` with `overrides`. Setting `node: false` leaves
  browser and Node.js globals available.
- `typescript` accepts a boolean or `TypeScriptOptions` with `overrides` and
  `overridesTypeAware`.
- `react`, `nextjs`, `vue`, `jest`, and `vitest` each accept a boolean or `TargetOptions`
  with `files` and `overrides`.
- `jsx` accepts a boolean or `JsxOptions`.
  - `jsx.a11y` accepts a boolean or `TargetOptions`. Passing `true` or an option object enables accessibility rules unless `jsx.a11y` is `false`. Both `jsx: false` and `jsx: { a11y: false }` disable the a11y rules.

### Type-Aware Options

Set `typeAware: true` to enable type-aware linting. Add `typeCheck: true` if you also want
TypeScript compiler diagnostics. [Oxlint rejects either option in a nested config](https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect),
even if you set it to `false`.

If you use this package in a nested config, you must use this package in the root config too: some rules are dynamically enabled/disabled based on the type aware linting status, and the root and nested configs need a compatible registry
protocol and a shared JavaScript context to select the same rules.
See [Type-Aware Linting](./type-aware.md) for backend setup and known limits.

### Scopes and File Replacement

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

The factory disables `no-console`, `node/no-top-level-await`, and `unicorn/no-process-exit` in JavaScript
and TypeScript files under any `scripts/` or `cli/` directory, and in files named `cli` with a source
extension such as `cli.js` or `cli.mts`.

The same exceptions apply to `*.config.<ext>` and `*.config.*.<ext>` files, including `vite.config.ts` and `vite.config.preview.mts`.

The factory also disables `typescript/explicit-function-return-type` for scripts and configuration files.

### Declaration and CommonJS Files

Declaration files (`.d.ts`, `.d.mts`, `.d.cts`) always skip `no-unused-vars`. `typescript/no-require-imports` only applies to TypeScript ES modules, so `.js`, `.cjs`, and `.cts` files can use `require()`.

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

The factory disables `max-nested-callbacks`, `no-unused-expressions`, `node/no-top-level-await` & `typescript/explicit-function-return-type` in test files.

These exceptions apply to the default test file patterns and any enabled runner's custom file patterns. Changing a runner's `files` keeps the exceptions on conventional test files, even if they are not included in any runner's file patterns.

### Ignores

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

### Override Precedence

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

### Named Blocks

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

### Composition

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
and `removeRules`.

The factory records `typeAware` when `oxlint()` runs and shares that value with nested configs
in the same process. Composer edits happen afterward and change only the emitted Oxlint
configuration, not the recorded value. For example, removing `lumirelle/type-aware` with
`.remove('lumirelle/type-aware')` or appending a block with `options: { typeAware: false }`
does not change which type-aware rules nested configs select. Pass the desired value
to `oxlint({ typeAware: ... })` if nested configs should use a different type-aware mode.

## Oxfmt Specific Configuration

### Customize Formatting Behavior

Compared to the default value of oxfmt, `oxfmt()` uses a **print width of 120, omits semicolons, prefers single quotes, places wrapped operators at the start of the line, and sorts Tailwind CSS classes. It also sorts imports within blank-line partitions (`partitionByNewline: true`) without adding blank lines between groups (`newlinesBetween: false`).**

Below example changes the spacing while keeping the sorting blank-line partitions.

> [!Note]
> Set `sortImports` to `true` for Oxfmt's own sorting defaults or `false` to disable sorting.

```ts
// oxfmt.config.ts
import { oxfmt } from '@lumirelle/code-style'

export default oxfmt({
  printWidth: 100,
  sortImports: { newlinesBetween: true },
  ignorePatterns: ['generated/**'],
})
```

Like [Oxlint's `ignores`](#ignores), custom `ignorePatterns` array appends to a default global exclusions. You can use the function form `oxfmt({ ignorePatterns: () => [] })` to clear the shared list or do something esle fun.

> [!Note]
> Oxfmt has it's built-in ignore list, please refer to [the official documentation](https://oxc.rs/docs/guide/usage/formatter/ignore-files.html).
