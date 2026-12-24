# Migrating from `@lumirelle/linter-config`

`@lumirelle/linter-config@0.1.x` shared a config between ESLint and Oxlint. `@lumirelle/code-style`
uses Oxlint for linting and Oxfmt for formatting. There is no compatibility layer or codemod, so
update your dependencies, imports, and config together.

If you used the defaults, start with [Dependency Changes](#dependency-changes) and
[Root Entry Imports](#root-entry-imports). If you customized the old config, use the
[option mapping](#option-and-flag-mapping) and [rule ID mapping](#legacy-module-and-rule-id-mapping)
to translate your settings.

## Stack Examples

Choose the example closest to your project. The [playground][playground] explains how to run
each one locally.

| Example                        | What to Compare with Your Project                                            |
| ------------------------------ | ---------------------------------------------------------------------------- |
| [JavaScript][stack-javascript] | ES module and CommonJS settings in nested packages                           |
| [TypeScript][stack-typescript] | Declaration files, `tsconfig.json`, and type-aware linting with `tsrs`       |
| [Node.js][stack-node]          | Default Node.js rules and automatic Jest detection                           |
| [Monorepo][stack-monorepo]     | Root and nested configs, test runners, and declaration builds                |
| [React][stack-react]           | File patterns for React, JSX accessibility, and Jest                         |
| [Next.js][stack-next]          | Allowed exports in App Router files and regular components                   |
| [Vue][stack-vue]               | `vue.files` and `no-undef` in a project that mixes JavaScript and TypeScript |
| [Svelte][stack-svelte]         | How Oxlint checks component scripts                                          |
| [Astro][stack-astro]           | How Oxlint checks frontmatter and scripts                                    |

## Dependency Changes

Remove the old plugin bundles and install `@lumirelle/code-style` with its required peers,
`oxlint >=1.98.0` and `oxfmt >=0.64.0`. Remove ESLint only if no other part of your project uses it.

```sh
nub remove -D @lumirelle/linter-plugins-eslint @lumirelle/linter-plugins-oxlint eslint
nub add -D @lumirelle/code-style oxlint oxfmt

# For type-aware linting, install one backend.
nub add -D tsrs
# Or use oxlint-tsgolint
nub add -D oxlint-tsgolint
```

If you use pnpm, run `pnpm remove` and `pnpm add` with the same package names. For npm,
use `npm uninstall` and `npm install`.

Remove scripts, cache entries, plugins, and parsers that only the old ESLint config used.
Check for `eslint-config-flat-gitignore`, `eslint-flat-config-utils`, `eslint-merge-processors`,
`@stylistic/eslint-plugin`, `@eslint-react/eslint-plugin`, `eslint-plugin-react-refresh`,
`@next/eslint-plugin-next`, and `eslint-plugin-vuejs-accessibility`.

Keep your language, framework, and test runner dependencies. The factory reads `dependencies`
and `devDependencies` from the nearest `package.json` to
[decide which rules to enable](./configuration.md#activation-and-detection).

## Root Entry Imports

Replace imports from `./eslint` and `./oxlint` with an import from the package root.

**Breaking change:** The package no longer has a default export. Change `import oxlint` to
`import { oxlint }` and keep `export default oxlint()` in your config file. Import types such as
`OxlintOptions`, `Rules`, and `TargetOptions` from `@lumirelle/code-style` as well.

For example, this root config enables type-aware linting and compiler diagnostics, ignores
test fixtures, and disables one TypeScript rule:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  typeAware: true,
  typeCheck: true, // Omit this if you run the TypeScript compiler separately.
  ignores: ['packages/config/test/fixtures/**'],
  overrides: { typescript: { 'typescript/strict-boolean-expressions': 'off' } },
})
```

In a nested package, call the same factory without the root options:

```ts
// packages/web/oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint()
```

## Removing Shared Configuration

If you shared `linter.config.ts` or `options.ts` between ESLint and Oxlint, move the settings
you still need into `oxlint.config.ts`. For example, your old config might have looked like this:

```ts
// Before: linter.config.ts
import type { Options } from '@lumirelle/linter-config'

export const options = {
  type: 'lib',
  typescript: { tsconfigPath: 'tsconfig.json' },
  oxlint: { typeAware: true, typeCheck: true },
  overrides: {
    'lumirelle/typescript/rules-type-aware': {
      rules: { 'ts/promise-function-async': 'off' },
    },
  },
} satisfies Options
```

Move `type` to the top level (it defaults to `'lib'`), move `typeAware` and `typeCheck` to the top level, and use the `typescript/` rule prefix.
You can drop `tsconfigPath`:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  type: 'lib',
  typeAware: true,
  typeCheck: true,
  typescript: {
    overridesTypeAware: { 'typescript/promise-function-async': 'off' },
  },
})
```

Once nothing imports the shared settings, delete the unused files and the old `eslint.config.js`.
Add a nested config only where a package needs its own rules. Oxlint uses the nearest config
for each file without merging in the parent config.

## Option and Flag Mapping

### Languages, Frameworks, and Test Runners

| Previous option                                      | How to migrate                                                                                                                                                                            |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type: 'lib' \| 'app'`                               | Keep `type`. It defaults to `'lib'`; `'app'` disables `typescript/explicit-function-return-type` and `typescript/explicit-module-boundary-types` by default.                              |
| `javascript`                                         | Use `javascript.overrides` to customize individual rules. You can't disable JavaScript rules as a group.                                                                                  |
| `typescript: true \| false`                          | Keep the boolean. With `false`, the factory applies JavaScript rules to TypeScript and component files.                                                                                   |
| `typescript.tsconfigPath`, `typescript.erasableOnly` | Remove both options. Keep your `tsconfig.json` and project references. The backend resolves the project automatically.                                                                    |
| `node`                                               | Keep the boolean or pass `{ overrides }`. The factory enables Node.js rules by default. Setting `node: false` leaves browser and Node.js globals available.                               |
| `react`, `nextjs`                                    | Keep the booleans or pass `{ files, overrides }`. The factory detects React from `react` or `react-dom` and Next.js from `next`.                                                          |
| `jsx`                                                | Use `jsx.a11y` for accessibility rules. The factory enables them when either React or Vue is enabled. Set `jsx: false` to disable them.                                                   |
| `vue.a11y`, `vue.vueVersion`, `vue.sfcBlocks`        | Remove or comment them, because the support for vue template linting is still in progress now.                                                                                            |
| `test`                                               | Use `jest` and `vitest` separately. Each accepts a boolean or `{ files, overrides }`. If you use both runners, [split their file patterns](./configuration.md#jest-and-vitest).           |
| `svelte`, `astro`, `componentExts`                   | Remove or comment these options. Oxlint extracts scripts from Svelte and Astro files and frontmatter from Astro pages, and the support for the template linting is still in progress now. |

### Project Settings

| Previous option | How to migrate                                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oxlint`        | Remove the wrapper. Move `oxlint.typeAware` and `oxlint.typeCheck` to the top level of the root config. There is no equivalent to `oxlint: false`. |
| `overrides`     | Use short block names and put rule IDs directly under each name. See [Overrides and Composition](#overrides-and-composition).                      |
| `gitignore`     | Remove this option. Oxlint reads `.gitignore` automatically.                                                                                       |
| `ignores`       | Keep your array to extend the defaults, or pass a callback to replace them.                                                                        |
| `isInEditor`    | Remove this option. Rule severities no longer change when you lint in an editor.                                                                   |

Remove `stylistic`, `formatters`, and `sort`. Configure formatting in [Oxfmt](#oxfmt-pairing).
The package also no longer accepts `solid`, `angular`, `unocss`, `perfectionist`, `pnpm`,
`e18e`, `regexp`, `antfu`, `command`, `eslint-comments`, `unused-imports`, `antislop`, `jsonc`,
`yaml`, `toml`, `markdown`, or `disables`. If you still need rules from those modules, add
them through a native Oxlint config or a JavaScript plugin.

## Legacy Module and Rule ID Mapping

If you used a Composer method such as `.override()`, update the block name as well as the
rule IDs. The tables below use full block names for Composer calls. For the `overrides` option,
use short names such as `typescript` instead.

| Previous rule ID or prefix             | New rule ID or prefix                                |
| -------------------------------------- | ---------------------------------------------------- |
| `ts/*`                                 | `typescript/*`                                       |
| `react-refresh/only-export-components` | `react/only-export-components`                       |
| `next/*`                               | `nextjs/*`                                           |
| `test/*`                               | `jest/*` or `vitest/*`, depending on the runner      |
| `test/no-only-tests`                   | `jest/no-focused-tests` or `vitest/no-focused-tests` |

The `import/*`, `unicorn/*`, `jsdoc/*`, `node/*`, `vue/*`, and `jsx-a11y/*` prefixes stay the
same. Check individual rule names before copying overrides. For example, React performance
rules use `react-perf/*`, and the default Node.js rules cover fewer cases than before.

| Previous block                                                                       | New block                                                                      |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `lumirelle/javascript/rules`, `lumirelle/javascript/setup`                           | `lumirelle/javascript`, `lumirelle/javascript/esm`                             |
| `lumirelle/typescript/rules`, `lumirelle/typescript/setup`                           | `lumirelle/typescript`, `lumirelle/typescript/esm`, `lumirelle/typescript/vue` |
| `lumirelle/typescript/rules-type-aware`                                              | `lumirelle/typescript` with `typescript.overridesTypeAware`                    |
| `lumirelle/jsx/setup`                                                                | `lumirelle/jsx-a11y`                                                           |
| `lumirelle/react/rules`, `lumirelle/react/setup`, `lumirelle/react/type-aware-rules` | `lumirelle/react`, `lumirelle/react/routes`                                    |
| `lumirelle/nextjs/rules`, `lumirelle/nextjs/setup`                                   | `lumirelle/nextjs`                                                             |
| `lumirelle/vue/rules`, `lumirelle/vue/setup`                                         | `lumirelle/vue`                                                                |
| `lumirelle/node/rules`, `lumirelle/node/setup`                                       | `lumirelle/node`, `lumirelle/node/commonjs`                                    |
| `lumirelle/test/rules`                                                               | `lumirelle/jest`, `lumirelle/vitest`                                           |

The JavaScript and TypeScript blocks now include the `imports`, `unicorn`, and `jsdoc` rules.
If you want an override to apply to both languages, set it in both blocks. See
[Named Blocks](./configuration.md#named-blocks) for the full list.

## Overrides and Composition

Remove the `rules` wrapper from each entry in `overrides`. Here's how the previous version
configured two TypeScript rules:

```ts
// Before
export default oxlint({
  overrides: {
    typescript: { rules: { 'ts/no-explicit-any': 'warn' } },
    'lumirelle/typescript/rules-type-aware': {
      rules: { 'ts/no-floating-promises': 'off' },
    },
  },
})
```

Use `overrides.typescript` for the first rule and `typescript.overridesTypeAware` for the
type-aware rule:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  overrides: { typescript: { 'typescript/no-explicit-any': 'warn' } },
  typescript: {
    overridesTypeAware: { 'typescript/no-floating-promises': 'off' },
  },
})
```

If the same rule appears in multiple places, `typescript.overrides` takes precedence over
`overrides.typescript`, and `typescript.overridesTypeAware` takes precedence over both.
See [Override Precedence](./configuration.md#override-precedence) for the full order.

The `files` option replaces the default scope for `jsx.a11y`, `react`, `nextjs`, `vue`, `jest`,
and `vitest`. To make an exception for specific files without replacing a whole scope, pass
an extra config after the factory options:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint(
  {
    ignores: ['generated/**'],
    overrides: { typescript: { 'typescript/strict-boolean-expressions': 'off' } },
  },
  {
    files: ['legacy/**'],
    rules: { 'no-console': 'off' },
  },
)
```

If you already use the Composer, you can edit a named block and append the exception in
the same chain:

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

## Ignores and Native Git Discovery

An `ignores` array extends the [default ignore list](./configuration.md#ignores).
To remove a default pattern, pass a callback that returns the list you want to use:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  ignores: (originals) => originals.filter((pattern) => pattern !== '**/dist'),
})
```

Oxlint reads `.gitignore` and `.git/info/exclude` separately. If Git also ignores `dist/`,
removing `**/dist` from the defaults won't make Oxlint check that directory. See
[Oxlint's ignore file reference][oxlint-ignores] for `--no-ignore` and related options.

## Type-Aware Linting and Backends

`typeAware` and `typeCheck` are **root-config-only** options. Oxlint rejects either option in
a nested config, even if you set it to `false`.

1. Install `tsrs` (recommended) or `oxlint-tsgolint` alongside Oxlint.
2. Set `typeAware: true` in the root config. Installing a backend doesn't enable type-aware linting.
3. Add `typeCheck: true` if you also want TypeScript compiler diagnostics.

Use `typescript.overridesTypeAware` to customize type-aware rules:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  typeAware: true,
  typescript: {
    overridesTypeAware: { 'typescript/no-floating-promises': 'off' },
  },
})
```

Some rule IDs change when you enable type-aware linting. For example, Oxlint reports
`typescript/only-throw-error` instead of `no-throw-literal`. Check the
[rule selection table](./type-aware.md#rule-selection) before moving your overrides.

If you previously set `tsconfigPath`, keep your `tsconfig.json` files and project references.
The backend selects a project for each file. The `--tsconfig` flag affects import resolution,
not which project the backend uses for type-aware linting.

Build any packages that provide declaration files before linting. Otherwise, the backend may
report `typescript/TS2307` for imports it can't resolve. The [monorepo example][stack-monorepo]
shows how to build and test packages that depend on each other.

## CLI, Child Invocation, and Editors

Run Oxlint from the workspace root so it loads the root config before the nested configs.
Use this package in both places so nested configs can read the root `typeAware` setting.
Starting a new process from a child directory can skip the root config entirely.

```sh
# Use the nearest config for each file.
oxlint .

# Apply a single config to the whole workspace.
oxlint -c oxlint.config.ts .

# Enable type-aware linting for one run.
oxlint --type-aware .

# Include TypeScript compiler diagnostics.
oxlint --type-aware --type-check .
```

Pass `--type-aware` before the first `--`. If you use a wrapper, make sure it forwards the flag.
See [CLI and Editors](./usage.md) for more examples.

### Editor and LSP Setup

In VS Code, install the [Oxc extension][oxlint-editors]. To recommend it to your team, add
the extension ID to `.vscode/extensions.json`:

```json
{
  "recommendations": ["oxc.oxc-vscode"]
}
```

To apply lint fixes when you save a file, add this setting to `.vscode/settings.json`:

```json
{
  "editor.codeActionsOnSave": {
    "source.fixAll.oxc": "always"
  }
}
```

Leave `oxc.typeAware` unset to follow the root config. An explicit editor setting overrides
Oxlint's configured value without updating the setting that nested configs use to select rules.

For Zed, JetBrains IDEs, Neovim, and other editors that use `oxlint --lsp`, see
[editor setup][oxlint-editors] and the [LSP configuration reference][oxlint-lsp-config].

## Known Limits and Component Paths

If nested packages report different rules after migration, check that the root config calls
the factory first and that all package copies share a compatible registry protocol and a
JavaScript context. [Known Limits](./type-aware.md#known-limits) covers separate processes,
wrappers, config reloads, and changes made through the Composer.

Oxlint matches the physical `.vue`, `.svelte`, or `.astro` file path. In a TypeScript project,
even components written entirely in JavaScript use TypeScript rules. If you relied on
`no-undef` for those components, restore it for the paths you know contain only JavaScript:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint(
  {},
  {
    files: ['components/Plain.vue'],
    rules: { 'no-undef': 'error' },
  },
)
```

Changing `vue.files` limits Vue rules and macro globals without changing the language rules
for other components. See [Components](./components.md) for Vue, Svelte, and Astro examples.

## Oxfmt Pairing

Move formatting preferences from the old `stylistic` and `formatters` options to
[`oxfmt.config.ts`][oxfmt-config]. Apply lint fixes before formatting:

```sh
oxlint --fix
oxfmt
```

In CI, replace the old ESLint and formatting checks with:

```sh
oxlint --deny-warnings
oxfmt --check
```

[stack-astro]: https://github.com/lumirelle/code-style/blob/main/playground/astro/README.md
[stack-javascript]: https://github.com/lumirelle/code-style/blob/main/playground/javascript/README.md
[stack-monorepo]: https://github.com/lumirelle/code-style/blob/main/playground/monorepo/README.md
[stack-next]: https://github.com/lumirelle/code-style/blob/main/playground/next/README.md
[stack-node]: https://github.com/lumirelle/code-style/blob/main/playground/node/README.md
[stack-react]: https://github.com/lumirelle/code-style/blob/main/playground/react/README.md
[stack-svelte]: https://github.com/lumirelle/code-style/blob/main/playground/svelte/README.md
[stack-typescript]: https://github.com/lumirelle/code-style/blob/main/playground/typescript/README.md
[stack-vue]: https://github.com/lumirelle/code-style/blob/main/playground/vue/README.md
[playground]: https://github.com/lumirelle/code-style/blob/main/playground/README.md
[oxlint-ignores]: https://oxc.rs/docs/guide/usage/linter/ignore-files.html#default-ignores
[oxlint-editors]: https://oxc.rs/docs/guide/usage/linter/editors.html
[oxlint-lsp-config]: https://oxc.rs/docs/guide/usage/linter/lsp-config-reference.html
[oxfmt-config]: https://github.com/lumirelle/code-style/blob/main/oxfmt.config.ts
