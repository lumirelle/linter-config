# Direct Migration Guide

This guide moves an existing consumer directly from the previous ESLint-and-Oxlint major version to
the native Oxlint-only package. There is no compatibility layer, shim or codemod: the old subpaths,
shared options and plugin bundles are removed, so replace the dependencies, imports and
configuration in one step. Oxlint checks code and Oxfmt owns formatting; the old `stylistic` and
`formatters` modules are retired.

Every complete configuration below is exercised against the built package, and the repository's
nine runnable Stack examples cover the supported project shapes.

## Stack Examples

Start from the Stack closest to your project. Each example uses the single Root entry, its own
nearest manifest and the same public configuration contract as a consumer project.

| Stack                            | Migration behavior shown                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`javascript`][stack-javascript] | Minimal install, ESM and CommonJS module kinds, nested manifest and config, no ESLint wiring   |
| [`typescript`][stack-typescript] | TypeScript declarations, `tsconfig.json`, `typeAware` and the `tsrs` backend                   |
| [`node`][stack-node]             | Default Node rules and Jest detection from the manifest                                        |
| [`monorepo`][stack-monorepo]     | Root and child configs, independent detection, runner split, explicit `-c`, declaration builds |
| [`react`][stack-react]           | Custom React, accessibility and Jest replacement scopes                                        |
| [`next`][stack-next]             | Next.js route exception inside custom React and Next.js scopes, ordinary component checks      |
| [`vue`][stack-vue]               | Vue JavaScript and TypeScript scripts, narrow `vue.files` and scoped `no-undef` restoration    |
| [`svelte`][stack-svelte]         | Native Svelte `<script>` extraction under the project language baseline                        |
| [`astro`][stack-astro]           | Native Astro frontmatter and eligible `<script>` extraction under the language baseline        |

[`playground/README.md`][playground] describes how to print or lint every registered Stack.

## Dependency Changes

Remove the old plugin bundles, ESLint and its wiring, then install the single package with its
required `oxlint >=1.98.0` peer. Install one type-aware backend only when you want semantic checks.

```sh
# Remove the retired bundles and ESLint wiring from the project.
nub remove -D @lumirelle/linter-plugins-eslint @lumirelle/linter-plugins-oxlint eslint

# Install the single package and its required Oxlint peer (>=1.98.0).
nub add -D @lumirelle/linter-config oxlint

# Recommended semantic backend; alternatively install oxlint-tsgolint.
nub add -D tsrs
# Or: nub add -D oxlint-tsgolint
```

Use `pnpm remove`/`pnpm add` or `npm uninstall`/`npm install` with the same package names in other
package managers.

- Delete `eslint.config.js` and any `eslint` script or cache entry that only ran the old ESLint
  factory. ESLint is no longer shipped or required; an optional ESLint extension may be considered
  after this major release.
- Remove `@lumirelle/linter-plugins-eslint`, `@lumirelle/linter-plugins-oxlint`,
  `eslint-config-flat-gitignore`, `eslint-flat-config-utils` and `eslint-merge-processors` when
  nothing else uses them. Remove optional plugin peers such as `@stylistic/eslint-plugin`,
  `@eslint-react/eslint-plugin`, `eslint-plugin-react-refresh`, `@next/eslint-plugin-next`,
  `eslint-plugin-vuejs-accessibility` and the Svelte/Astro/Markdown/JSONC/YAML/TOML/format parsers
  when nothing else uses them.
- Keep the project dependencies that drive detection and type resolution: `typescript` or
  `@typescript/native-preview` for TypeScript, `react` or `react-dom`, `next`, `vue`, `jest` and
  `vitest`. Backends such as `tsrs` or `oxlint-tsgolint` never activate TypeScript or semantic
  linting by themselves.
- `@lumirelle/linter-config` keeps only two internal runtime dependencies,
  `oxlint-flat-config` and `@oxlint-flat-config/composer`; do not import low-level helpers from
  them.

## Root Entry Imports

The package has one Root entry (`.`). It exports the `oxlint` factory as both the default export and
the named `oxlint` export, together with the public option and type declarations. The `./eslint`
and `./oxlint` subpaths are removed.

```ts
// Before: separate linter subpaths
import { eslint } from '@lumirelle/linter-config/eslint'
import { oxlint } from '@lumirelle/linter-config/oxlint'

// After: one Root entry for the default and named factory plus types
import oxlint, { oxlint as namedOxlint } from '@lumirelle/linter-config'
import type { OxlintOptions, Rules, TargetOptions } from '@lumirelle/linter-config'

const sameFactory: typeof oxlint = namedOxlint
const options: OxlintOptions = {}
const rules: Rules = { 'no-console': 'warn' }
const target: TargetOptions = { files: ['apps/web/**/*.tsx'] }
void [sameFactory, options, rules, target]
```

The direct migration example from the design decisions is a root config with explicit root options,
enabled ignores and native rule overrides:

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
  typeCheck: true, // Only when compiler diagnostics are wanted.
  ignores: ['packages/config/test/fixtures/**'],
  overrides: { typescript: { 'typescript/strict-boolean-expressions': 'off' } },
})
```

A nested package config imports the same Root entry and usually needs no options:

```ts
// packages/web/oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint()
```

`oxlint(options?, ...userConfigs)` returns a thenable Composer of native Oxlint blocks. Extra
configuration inputs are appended after the built-in blocks and accept nested arrays, falsy values
and awaitables.

## Removing Shared Configuration

The old repository shared one `linter.config.ts` or per-example `options.ts` object between the
ESLint and Oxlint factories. The native package needs neither: each configuration file calls the
factory directly and detection reads the nearest `package.json` relative to that calling file.

```ts
// Before: linter.config.ts shared by both subpaths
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

```js
// Before: eslint.config.js
import { eslint } from '@lumirelle/linter-config/eslint'
import { options } from './linter.config.ts'

export default eslint(options)
```

```ts
// Before: oxlint.config.ts
import { oxlint } from '@lumirelle/linter-config/oxlint'
import { options } from './linter.config.ts'

export default oxlint(options)
```

Delete `linter.config.ts`, `eslint.config.js` and the old example or workspace `options.ts` files.
Replace the root config with the direct example above, and add a short `oxlint.config.ts` to each
package that needs its own configuration. Oxlint owns nested discovery and validation; it uses the
nearest config for each file without implicitly merging parent configuration contents.

If you still keep a local helper that calls the factory, prefer calling the factory in the
`oxlint.config.ts` itself: a helper module is not a configuration frame and may not preserve the
original config location or CLI arguments.

## Option and Flag Mapping

Most old flags moved to a short target key, a root option or a target option object. Retired flags
are removed rather than ignored.

| Legacy option or flag                                                                                                                                                                              | Native replacement                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type: 'lib' \| 'app'`                                                                                                                                                                             | Removed. The reviewed TypeScript baseline includes library-grade checks such as `typescript/explicit-function-return-type`; turn any of them off through `overrides.typescript` when an application profile wants the old behavior.                                                                 |
| `oxlint: true \| { typeAware, typeCheck }`                                                                                                                                                         | Remove the `oxlint` wrapper and the old Bridge switch. Move old `oxlint.typeAware` and `oxlint.typeCheck` values to the top-level root `typeAware` and `typeCheck` options. `oxlint: false` has no replacement.                                                                                     |
| `typescript: { tsconfigPath, erasableOnly }`                                                                                                                                                       | `typescript` now accepts `boolean \| { overrides, overridesTypeAware }`. Keep `tsconfig.json`/project references in the project; Oxlint and the backend resolve the project automatically. There is no `erasableOnly` package flag.                                                                 |
| `typescript: true \| false`                                                                                                                                                                        | Still supported. `false` disables the typed baseline and keeps the JavaScript fallback on typed and component files. Backends and `tsconfig` files do not activate TypeScript.                                                                                                                      |
| `vue: { a11y, vueVersion, sfcBlocks }`                                                                                                                                                             | `vue` accepts `boolean \| { files, overrides }`. Vue runs natively through Oxlint; configure accessibility with `jsx`/`jsx.a11y` (the accessibility default scope is `**/*.{jsx,tsx}`; include `.vue` paths in `jsx.a11y.files` when needed). `vueVersion` and the SFC processor flags are removed. |
| `react: boolean`, `nextjs: boolean`                                                                                                                                                                | Accept `boolean \| { files, overrides }`, detected from `react`/`react-dom` and `next` unless overridden. `files` replaces the target scope for all of its rules.                                                                                                                                   |
| `node: boolean`                                                                                                                                                                                    | Default on and still accepts `boolean \| { overrides }`; `node: false` disables Node rules while browser and Node globals stay active. `node` does not accept `files`.                                                                                                                              |
| `jsx: boolean`                                                                                                                                                                                     | Accepts `boolean \| { a11y?: boolean \| { files, overrides } }`. Omitted accessibility follows active React or Vue, `jsx: false` disables it and `jsx.a11y` configures it. The `jsx` override key aliases `lumirelle/jsx-a11y`.                                                                     |
| `svelte`, `astro`, `solid`, `angular`, `unocss`                                                                                                                                                    | No dedicated target options or blocks. Svelte and Astro are natively extracted under the language baselines; the other legacy modules are retired. Append a native config or JS plugin for an extra rule set.                                                                                       |
| `test: boolean \| { overrides }`                                                                                                                                                                   | Split into `jest` and `vitest` targets, each detected from its manifest dependency and accepting `boolean \| { files, overrides }`. The `max-nested-callbacks` exception is built in for conventional tests and active runner scopes.                                                               |
| `componentExts`                                                                                                                                                                                    | Removed. Component extensions and language baselines are built in; use a target's replacement `files` or an appended native config for an extra extension.                                                                                                                                          |
| `gitignore: boolean \| options`                                                                                                                                                                    | Removed. Oxlint owns native `.gitignore` discovery; the package does not parse `.gitignore` a second time. Use Oxlint's `--no-ignore` controls when a run must ignore repository ignore sources.                                                                                                    |
| `ignores`                                                                                                                                                                                          | Still an array that extends the local defaults; a callback now receives a fresh copy of the defaults and returns the replacement list.                                                                                                                                                              |
| `isInEditor`                                                                                                                                                                                       | Removed. The package no longer changes autofixable severities in editor environments.                                                                                                                                                                                                               |
| `overrides`                                                                                                                                                                                        | Top-level `overrides` is keyed by short block names and carries rules only; target option objects carry `<block>.overrides` and `files`, and `typescript.overridesTypeAware` tunes semantic rules. See [Overrides and Composition](#overrides-and-composition).                                     |
| `perfectionist`, `stylistic`, `formatters`, `sort`, `pnpm`, `e18e`, `regexp`, `antfu`, `command`, `eslint-comments`, `unused-imports`, `antislop`, `jsonc`, `yaml`, `toml`, `markdown`, `disables` | Retired as package flags. The reviewed native inventory covers the supported language/framework rules; Oxfmt owns formatting. Append a native configuration or JS plugin when a project needs another legacy rule set.                                                                              |
| `javascript`                                                                                                                                                                                       | New `ModuleOptions` with `overrides` only. JavaScript is always active and cannot be disabled.                                                                                                                                                                                                      |

The old `oxlint` boolean Bridge is gone; there is no separate ESLint configuration to keep in
sync.

## Legacy Module and Rule ID Mapping

Old `ModuleId` values and emitted names do not all have a one-to-one native block. The table maps
the retained concepts and the prefix changes; rules that are not in the reviewed inventory can be
re-added through an appended native configuration.

| Legacy module or block name                                                                                                                                                                                    | Native block or replacement                                                                 | Rule ID changes and notes                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `javascript`                                                                                                                                                                                                   | `lumirelle/javascript`                                                                      | Always active. Old `lumirelle/javascript/setup` and `lumirelle/javascript/rules` are replaced by the single block.                                                                                                      |
| `imports`, `unicorn`, `jsdoc`                                                                                                                                                                                  | Folded into `lumirelle/javascript` and `lumirelle/typescript`                               | `import/*`, `unicorn/*`, `jsdoc/*` keep their prefixes; `antfu/*` rules are retired. The two language baselines are independent, so JS overrides do not change TS.                                                      |
| `typescript`                                                                                                                                                                                                   | `lumirelle/typescript` (plus `lumirelle/typescript/vue` when Vue is active)                 | `ts/*` becomes `typescript/*`; old `lumirelle/typescript/rules-type-aware` maps to semantic declarations plus `typescript.overridesTypeAware`. Root `lumirelle/type-aware` comes from explicit `typeAware`/`typeCheck`. |
| `node`                                                                                                                                                                                                         | `lumirelle/node` and `lumirelle/node/commonjs`                                              | `node/*` keeps its prefix. The reviewed inventory is smaller than the legacy module; append a config or override for a removed rule.                                                                                    |
| `react`                                                                                                                                                                                                        | `lumirelle/react`                                                                           | `react-refresh/only-export-components` becomes `react/only-export-components`; React performance selections use `react-perf/*`. Review old `react/*` names.                                                             |
| `nextjs`                                                                                                                                                                                                       | `lumirelle/nextjs` and `lumirelle/react/routes`                                             | `next/*` becomes `nextjs/*`. The route export exception is built into `react/only-export-components` at the React, Next.js and route intersection.                                                                      |
| `vue`                                                                                                                                                                                                          | `lumirelle/vue`                                                                             | `vue/*` keeps its prefix. Script-setup macros, typed checks and the Vue rules are built in; old template layout rules move to Oxfmt.                                                                                    |
| `jsx`                                                                                                                                                                                                          | `lumirelle/jsx-a11y` via `jsx` / `jsx.a11y`                                                 | `jsx-a11y/*` keeps its prefix. The old `lumirelle/jsx/setup` was parser setup without rules.                                                                                                                            |
| `test`                                                                                                                                                                                                         | `lumirelle/jest` and `lumirelle/vitest`                                                     | `test/*` becomes `jest/*` or `vitest/*`; for example `test/no-only-tests` becomes `jest/no-focused-tests` or `vitest/no-focused-tests`. Review both runner lists.                                                       |
| `ignores`                                                                                                                                                                                                      | `ignores` option / `lumirelle/ignores`                                                      | Arrays extend the default list; callbacks replace it.                                                                                                                                                                   |
| `svelte`, `astro`                                                                                                                                                                                              | No dedicated block; native extraction uses `lumirelle/javascript` or `lumirelle/typescript` | Physical `.svelte`/`.astro` files receive the project language baseline. No parser or plugin peer is needed.                                                                                                            |
| `antfu`, `command`, `eslint-comments`, `e18e`, `perfectionist`, `regexp`, `stylistic`, `formatters`, `antislop`, `solid`, `unocss`, `angular`, `jsonc`, `yaml`, `toml`, `markdown`, `sort`, `pnpm`, `disables` | No dedicated native block                                                                   | Retired as modules. Formatting belongs to Oxfmt; append a native configuration or JS plugin for any rule set you still need.                                                                                            |

Common Composer name changes follow the same mapping:

| Legacy emitted name                                                                  | Native block name                                               |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `lumirelle/javascript/rules`, `lumirelle/javascript/setup`                           | `lumirelle/javascript` (and `lumirelle/javascript/esm`)         |
| `lumirelle/typescript/rules`, `lumirelle/typescript/setup`                           | `lumirelle/typescript` (and `lumirelle/typescript/esm`)         |
| `lumirelle/typescript/rules-type-aware`                                              | `lumirelle/typescript` with `typescript.overridesTypeAware`     |
| `lumirelle/jsx/setup`                                                                | `lumirelle/jsx-a11y`                                            |
| `lumirelle/react/rules`, `lumirelle/react/setup`, `lumirelle/react/type-aware-rules` | `lumirelle/react` (route exception in `lumirelle/react/routes`) |
| `lumirelle/nextjs/rules`, `lumirelle/nextjs/setup`                                   | `lumirelle/nextjs`                                              |
| `lumirelle/vue/rules`, `lumirelle/vue/setup`                                         | `lumirelle/vue`                                                 |
| `lumirelle/node/rules`, `lumirelle/node/setup`                                       | `lumirelle/node` (and `lumirelle/node/commonjs`)                |
| `lumirelle/test/rules`                                                               | `lumirelle/jest` or `lumirelle/vitest`                          |
| `lumirelle/ignores`                                                                  | `lumirelle/ignores`                                             |

The primary native blocks are `lumirelle/type-aware`, `lumirelle/javascript`,
`lumirelle/typescript`, `lumirelle/jsx-a11y`, `lumirelle/react`, `lumirelle/nextjs`,
`lumirelle/vue`, `lumirelle/node`, `lumirelle/jest` and `lumirelle/vitest`. Conditional blocks
are also addressable: `lumirelle/ignores`, `lumirelle/base`, `lumirelle/javascript/esm`,
`lumirelle/typescript/esm`, `lumirelle/typescript/vue`, `lumirelle/node/commonjs`,
`lumirelle/react/routes` and `lumirelle/tests`.

## Overrides and Composition

Top-level `overrides` uses short block names and native rule IDs. Block-level `<block>.overrides`
merges after the top-level entry, and `typescript.overridesTypeAware` applies after both to semantic
TypeScript rules. Disabled targets stay disabled.

```ts
// Before: legacy module overrides and emitted Config object names
export default oxlint({
  overrides: {
    'typescript': {
      rules: {
        'ts/no-explicit-any': 'error',
        'ts/strict-boolean-expressions': 'off',
      },
    },
    'lumirelle/typescript/rules-type-aware': {
      rules: { 'ts/no-floating-promises': 'off' },
    },
  },
})
```

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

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

A target's `files` replaces the default scope for **all** of its contributions, including rules,
globals, overrides and conditional exceptions. Only accessibility, React, Next.js, Vue, Jest and
Vitest accept `files`. JavaScript, TypeScript and Node do not.

Extra configurations are appended after the built-in blocks. Pass native config objects, nested
arrays, falsy values or awaitables directly to the factory:

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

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

The returned Composer supports `append`, `prepend`, `insertBefore`, `insertAfter`, `override`,
`replace`, `remove`, `overrideRules` and `removeRules`:

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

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

Override precedence runs from the built-in rules and conditions through top-level `overrides[block]`,
block `<block>.overrides`, `typescript.overridesTypeAware`, appended `userConfigs`, and finally
Composer operations. Composer edits after evaluation do not rewrite the shared root registry record
used for nested semantic selection.

## Ignores and Native Git Discovery

The package keeps a local default ignore list adapted from
[`@antfu/eslint-config` v9.5.1 `GLOB_EXCLUDE`][glob-exclude]. An array extends the defaults. A
callback receives a fresh copy of the defaults and returns the replacement list:

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint({
  ignores: originals => originals.filter(pattern => pattern !== '**/dist'),
})
```

The old `gitignore` option and its `eslint-config-flat-gitignore` parsing are removed. Repository
`.gitignore` files stay in Oxlint's native discovery during file selection, so the package does not
run a second ignore parser and no longer merges `.gitignore` entries into the emitted ignore list.
See Oxlint's [ignore files reference][oxlint-ignores] for native `.gitignore`, `.git/info/exclude`
and `--no-ignore` behavior.

## Type-Aware Linting and Backends

`typeAware` and `typeCheck` are optional, **root-config-only** booleans. Oxlint reports an error if
either option is set in a nested config, even when set to `false`. The factory emits only explicitly
supplied values, including `false`; when both are omitted it emits no `lumirelle/type-aware` block.

- `typeAware` selects the conditional semantic replacements and is recorded for nested configs.
- `typeCheck` adds TypeScript compiler diagnostics and requires type-aware linting to be enabled.
  It never selects conditional semantic rules.
- An exact `--type-aware` token before the first `--` selects semantic replacements for one CLI run
  without changing the emitted default. `--type-check` and `typeCheck` never select them.
- Saved semantic `typescript/*` declarations stay in the emitted configuration while selection is
  off, so a one-off `--type-aware` run can activate them.

The conditional swaps are reviewed as one inventory: JavaScript keeps `no-throw-literal` and
`prefer-promise-reject-errors` when selection is off and switches to `typescript/only-throw-error`
and `typescript/prefer-promise-reject-errors` when on. TypeScript keeps seven fallback rules when
selection is off and turns them off in favor of `typescript/no-implied-eval`,
`typescript/only-throw-error`, `typescript/prefer-promise-reject-errors`, `typescript/require-await`,
`typescript/await-thenable`, `typescript/prefer-string-starts-ends-with` and
`typescript/prefer-includes` when on.

Install `tsrs` (recommended, 7.1.0 or newer) or `oxlint-tsgolint` (7.1.2000 is compatible with
this inventory) alongside `oxlint`. Oxlint discovers and selects the backend; the package never
detects, installs or filters rules by backend. When both backends are available Oxlint prefers
`tsrs-lint`; set `OXLINT_TSGOLINT_PATH` to override backend selection for isolated runs. Type-aware
runs without a backend fail with Oxlint's missing type-aware linter message, while non-semantic
runs do not need one. Neither backend installation nor a `tsconfig.json` enables semantic linting or
TypeScript detection.

Use `typescript.overridesTypeAware` for semantic rule tuning:

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
  typescript: {
    overridesTypeAware: { 'typescript/no-floating-promises': 'off' },
  },
})
```

Project references, `tsconfig` selection and unmatched files are backend concerns. Oxlint discovers
the relevant `tsconfig.json` for each file; `--tsconfig` only overrides import resolution and
type-aware linting still resolves the appropriate project automatically. Build dependency packages
so their declaration files exist before semantic runs: missing declaration output can leave imported
types unresolved and produce `typescript/TS2307` instead of the expected semantic rule. Files
outside a `tsconfig` include remain lint inputs and keep syntax rules, with declaration-dependent
behavior left to the backend and project configuration. The `monorepo` Stack shows the workspace
prerequisite:

```sh
cd playground/monorepo
nub run build    # tsc --build for the workspace declarations before semantic linting
nub run test
```

The monorepo example's `mise.toml` build task also runs during the repository `mise run build` before
`mise run play:stacks` consumes the example. See [Type-Aware Linting](./type-aware.md) for the full
semantic matrix.

## CLI, Child Invocation, and Editors

Oxlint discovers the nearest `oxlint.config.ts`, `oxlint.config.mts` or `.oxlintrc` for each file.
Nested configuration discovery does not implicitly merge parent configuration contents; each
configuration's factory detects its own nearest manifest. An explicit `-c` or `--config` disables
nested discovery for that run.

```sh
# Root invocation: root and child configs evaluate together.
oxlint .

# Fresh child invocation: may load only the child config, so the root record is absent.
cd packages/web && oxlint .

# Explicit configuration: disables nested configuration lookup.
oxlint -c oxlint.config.ts .

# One-run semantic override; exact token before --.
oxlint --type-aware .

# After -- the token is positional, not an Oxlint flag.
oxlint . -- --type-aware

# Compiler diagnostics require type-aware linting to be enabled.
oxlint --type-check --type-aware .
```

For nested configs, use this package in the root config and set `typeAware` on the factory. The
factory records this setting on `globalThis` in Oxlint's JavaScript runtime. Nested configs use that
record to select rules, not to enable semantic linting. This requires a compatible registry protocol
and a shared JavaScript context. The root config must evaluate first, and compatible package copies
share state through the versioned `Symbol.for` registry keyed by normalized config location.
Nested configs never emit inherited root options and must not set either root-only option, even to
`false`.

### Editor and LSP Setup

Oxlint editor integrations run the locally installed `oxlint --lsp` from your project. In VS Code
and compatible editors, install the official [Oxc VS Code extension][oxlint-editors] and optionally
recommend it in `.vscode/extensions.json`:

```json
{
  "recommendations": ["oxc.oxc-vscode"]
}
```

Enable fix-on-save through `.vscode/settings.json` when wanted:

```json
{
  "editor.codeActionsOnSave": {
    "source.fixAll.oxc": "always"
  },
  "oxc.typeAware": true
}
```

When `oxc.typeAware` is unset, the extension uses the root config's emitted `options.typeAware` value;
setting it explicitly overrides that config value. Install `tsrs` or `oxlint-tsgolint` in the project
for type-aware editor checks. Zed, JetBrains, Neovim and other LSP editors use the same local
`oxlint --lsp`; see Oxlint's [editor setup][oxlint-editors] and
[LSP configuration reference][oxlint-lsp-config] for each client.

The language server resolves a configuration from the edited document, including when it launches
outside the workspace, and reloads re-evaluate config files. Editor coordination still requires the
root and child configs to use this package, the root config to evaluate first, and a shared
JavaScript context with a compatible registry protocol. Later Composer edits or editor-side option
changes do not rewrite the root registry record or emit inherited options.

## Known Limits and Component Paths

- **Native roots:** a root config that bypasses this factory writes no registry record. Replacing a
  factory root with a native config invalidates the old file revision, so nested selection falls
  back to its default rather than reading the native root's options.
- **Evaluation order:** the root config must evaluate before nested configs. If a child evaluates
  first, or the root did not evaluate in the same context, conditional replacements use the child
  default or the CLI token.
- **Fresh child invocation:** running Oxlint from a child directory may load only the child config
  in a fresh process, so the root record is absent until the root config evaluates there.
- **Isolated contexts and protocol mismatch:** workers, separate runtimes and package copies using
  different registry protocol versions do not share records; package version numbers do not enforce
  protocol compatibility.
- **Metadata validation:** file revision checks catch config replacement, deletion and recreation,
  but cannot observe arbitrary dependency changes or editor overrides.
- **Physical component paths:** native overrides match the physical `.vue`, `.svelte` or `.astro`
  path, not each embedded script language. A JavaScript `<script>` in a typed Vue project uses the
  typed baseline and loses `no-undef`; a `lang="ts"` script in a JavaScript project uses the
  JavaScript baseline and loses typed checks. The same applies to Svelte `<script>` and Astro
  frontmatter/scripts.
- **Extraction coverage:** Oxlint checks Vue scripts, Svelte scripts and Astro frontmatter plus
  eligible `<script>` regions. Templates, markup, styles, non-JS data and dedicated framework blocks
  beyond the reviewed Vue target are not promised; Vue layout rules belong to Oxfmt.

For a known JavaScript-only Vue path in a mixed TypeScript project, append a scoped override that
restores `no-undef`. The `vue` Stack uses the same pattern for its `legacy` components:

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint(
  {},
  {
    files: ['components/Plain.vue'],
    rules: { 'no-undef': 'error' },
  },
)
```

Narrow `vue.files` when only some components should receive Vue plugin rules, typed Vue setup checks,
macro globals and Vue overrides; independent language baselines remain active outside that scope, so
excluded `.vue` files keep the typed baseline and retired JavaScript-only rules in a TypeScript
project or the JavaScript baseline in a JavaScript project. See
[Components](./components.md) for the Vue layering and Svelte/Astro details.

## Oxfmt Pairing

Oxlint checks code and Oxfmt owns formatting, so lint fixes and formatter output converge. The old
`stylistic`, `formatters` and stylistic sort modules are retired rather than reintroduced as a
switch. Keep `.oxfmtrc.json` and run the handoff in this order:

```sh
oxlint --fix
oxfmt --write
oxlint --deny-warnings
oxfmt --check
```

Repeat the writes and compare fixture bytes after each tool so a formatter rewrite cannot hide an
earlier lint rewrite. The formatter handoff test exercises this order on cleanable JavaScript,
TypeScript and Vue fixtures; see [CLI and Editors](./usage.md#formatting-handoff) and the
[Oxfmt configuration][oxfmt-config].

[stack-astro]: https://github.com/lumirelle/linter-config/blob/main/playground/astro/README.md
[stack-javascript]: https://github.com/lumirelle/linter-config/blob/main/playground/javascript/README.md
[stack-monorepo]: https://github.com/lumirelle/linter-config/blob/main/playground/monorepo/README.md
[stack-next]: https://github.com/lumirelle/linter-config/blob/main/playground/next/README.md
[stack-node]: https://github.com/lumirelle/linter-config/blob/main/playground/node/README.md
[stack-react]: https://github.com/lumirelle/linter-config/blob/main/playground/react/README.md
[stack-svelte]: https://github.com/lumirelle/linter-config/blob/main/playground/svelte/README.md
[stack-typescript]: https://github.com/lumirelle/linter-config/blob/main/playground/typescript/README.md
[stack-vue]: https://github.com/lumirelle/linter-config/blob/main/playground/vue/README.md
[playground]: https://github.com/lumirelle/linter-config/blob/main/playground/README.md
[glob-exclude]: https://github.com/antfu/eslint-config/blob/v9.5.1/src/globs.ts
[oxlint-ignores]: https://oxc.rs/docs/guide/usage/linter/ignore-files.html#default-ignores
[oxlint-editors]: https://oxc.rs/docs/guide/usage/linter/editors.html
[oxlint-lsp-config]: https://oxc.rs/docs/guide/usage/linter/lsp-config-reference.html
[oxfmt-config]: https://github.com/lumirelle/linter-config/blob/main/.oxfmtrc.json
