# Configuration Guide

This guide covers the public contract of `@lumirelle/linter-config`: installation, the Root entry
factory, target activation, file scopes, ignores, overrides and composition. For semantic linting,
see [Type-Aware Linting](./type-aware.md); for Vue, Svelte and Astro behavior, see
[Components](./components.md).

## Installation

`@lumirelle/linter-config` is a single native Oxlint configuration package. It exports one Root entry
(`.`) and requires `oxlint >=1.98.0` as a non-optional peer dependency.

```sh
nub add -D @lumirelle/linter-config oxlint@^1.98.0
# Or PNPM
pnpm add -D @lumirelle/linter-config oxlint@^1.98.0
# Or NPM
npm install -D @lumirelle/linter-config oxlint@^1.98.0
```

Its only runtime dependencies stay internal: `oxlint-flat-config` and
`@oxlint-flat-config/composer`. Low-level helper functions from those packages are not re-exported.

Type-aware semantic linting is opt-in. Install `tsrs` (recommended) or `oxlint-tsgolint` alongside
Oxlint when you want semantic checks; the configuration does not detect a backend or activate
semantic linting from an installation. See [Backend Selection](./type-aware.md#backend-selection).

## Root Entry and Factory

The package's `.` specifier is the Root entry. It exports the `oxlint` factory as both the default
export and the named `oxlint` export, together with public option and type declarations:
`BlockName`, `Composer`, `ConfigInput`, `JsxOptions`, `ModuleOptions`, `OxlintOptions`, `RuleConfig`,
`Rules`, `TargetOptions` and `TypeScriptOptions`.

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
  typeCheck: true, // Only when compiler diagnostics are wanted.
})
```

`oxlint(options?, ...userConfigs)` resolves the project of the calling configuration, builds named
blocks and returns a thenable [Composer](#composition). Extra configuration inputs are appended after
the built-in blocks and accept native Oxlint configs, nested arrays, falsy values and awaitables.

The factory locates the calling configuration from the current call stack, not from the working
directory. If the package is called from a helper module, the calling configuration frame is
preferred when one is available; see [Scripts and Wrappers](./usage.md#scripts-and-wrappers).

## Activation and Detection

The factory walks upward from the calling configuration's directory to the nearest `package.json`
and counts only direct `dependencies` and `devDependencies`. It does not use
workspace hoisting, does not crawl workspaces and does not use `process.cwd()` as project identity.
A missing manifest falls back silently to an empty manifest, leaving JavaScript and Node active.

Each configuration detects its own project independently. Oxlint owns nested configuration discovery
and validation: it uses the nearest configuration for a file without implicitly merging parent
configuration contents, and an explicit `-c` or `--config` disables nested discovery. See
[CLI and Editor Usage](./usage.md#command-line).

| Target                | Option key   | Detected from direct manifest entries      | Default              |
| --------------------- | ------------ | ------------------------------------------ | -------------------- |
| JavaScript            | `javascript` | None                                       | Always active        |
| TypeScript            | `typescript` | `typescript`, `@typescript/native-preview` | Detected             |
| JSX accessibility     | `jsx`        | Active React or Vue                        | Follows React or Vue |
| React and performance | `react`      | `react`, `react-dom`                       | Detected             |
| Next.js               | `nextjs`     | `next`                                     | Detected             |
| Vue                   | `vue`        | `vue`                                      | Detected             |
| Node                  | `node`       | None                                       | On                   |
| Jest                  | `jest`       | `jest`                                     | Detected             |
| Vitest                | `vitest`     | `vitest`                                   | Detected             |

`tsconfig` files and type-aware backends such as `tsrs` or `oxlint-tsgolint` neither activate
TypeScript nor enable semantic linting.

## Explicit Toggles

Explicit options win over detection. A boolean `true` forces a target on, `false` disables it, and an
option object enables the target while carrying that target's configuration.

- `javascript` accepts `ModuleOptions` with `overrides` only. JavaScript is always active and cannot
  be disabled, even if `javascript: false` is passed at runtime.
- `typescript` accepts `boolean | TypeScriptOptions`, where `TypeScriptOptions` has `overrides` and
  `overridesTypeAware`. TypeScript keeps its own baseline and overrides instead of inheriting the
  JavaScript baseline.
- `jsx` accepts `boolean | JsxOptions`; `jsx.a11y` configures accessibility with
  `boolean | TargetOptions`. Omitted accessibility follows active React or Vue, `true` forces it,
  and `jsx: false` or `jsx: { a11y: false }` disables it. The `jsx` option key and the
  `lumirelle/jsx-a11y` block address the same accessibility block.
- `react`, `nextjs`, `vue`, `jest` and `vitest` accept `boolean | TargetOptions`, where
  `TargetOptions` adds `files` to `ModuleOptions`.
- `node` accepts `boolean | ModuleOptions`. Node rules are on by default and can be disabled with
  `node: false`; browser and Node globals stay active regardless.
- `typeAware`, `typeCheck`, `ignores` and `overrides` are root options described below and in
  [Type-Aware Linting](./type-aware.md).

```ts
// oxlint.config.ts
export default oxlint({
  typescript: { overrides: { 'typescript/no-explicit-any': 'warn' } },
  react: false,
  node: false,
  jsx: { a11y: { files: ['apps/web/**/*.tsx'] } },
})
```

## Type-Aware Options

`typeAware` and `typeCheck` are optional root-only booleans. Oxlint reports an error if either is set
in a nested config, even when set to `false`; emitted options contain only explicitly supplied
values, including `false`. Only `typeAware` selects conditional semantic rules, and neither backend
installation nor `tsconfig` activates semantic linting. See [Type-Aware Linting](./type-aware.md) for
rule selection, backend choice and compiler diagnostics.

For nested configs, use this package in the root config and set `typeAware` on the factory. The
factory records this setting on `globalThis` in Oxlint's JavaScript runtime. Nested configs use that
record to select rules, not to enable semantic linting. This requires a compatible registry protocol
and a shared JavaScript context.

The root config must evaluate first, and compatible package copies share the versioned registry
protocol. Native roots, isolated contexts, protocol mismatches, wrappers and later Composer or
editor changes have limits documented in [Known Limits](./type-aware.md#known-limits). See the
[Oxlint nested configuration reference](https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect)
for root-only option validation.

## Scopes and File Replacement

The factory emits unscoped defaults for JavaScript and TypeScript language baselines, Node, tests and
condition metadata, plus scoped blocks for targets:

- **Program files** (`lumirelle/node`): `**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue,svelte,astro}`.
- **JavaScript** (`lumirelle/javascript`): JavaScript and JSX files, Vue files, and typed files when
  TypeScript is disabled. Its ESM-only condition covers `.mjs` or `.js`/`.jsx`/`.mjs` depending on
  module kind.
- **TypeScript** (`lumirelle/typescript`): `**/*.{ts,tsx,mts,cts,svelte,astro}`, plus `**/*.vue`
  when Vue is inactive. When Vue is active, `lumirelle/typescript/vue` applies the typed baseline and
  retires JavaScript-only rules on every `**/*.vue` file, independent of `vue.files`.
- **Accessibility** (`lumirelle/jsx-a11y`) and **React** (`lumirelle/react`): `**/*.{jsx,tsx}`.
- **Next.js** (`lumirelle/nextjs`): `**/*.{js,jsx,ts,tsx}`.
- **Vue** (`lumirelle/vue`): `**/*.vue`.
- **Tests** (`lumirelle/tests`): `**/__tests__/**/*` and
  `**/*.{test,spec}.{js,mjs,cjs,jsx,ts,mts,cts,tsx}`, plus active runner scopes.
- **Jest** (`lumirelle/jest`) and **Vitest** (`lumirelle/vitest`): the conventional test globs by
  default.

Only `jsx.a11y`, `react`, `nextjs`, `vue`, `jest` and `vitest` accept replacement `files`. A
target's `files` **replaces the default scope for all of its contributions**, including plugin rules,
Vue macro globals, overrides and conditional exceptions. `javascript`, `typescript` and `node` do
not accept `files`.

Important scope interactions:

- **Independent language baselines.** JavaScript and TypeScript overrides do not propagate to each
  other. `vue.files` narrows Vue plugin, setup and override contributions, but language baselines
  remain outside the Vue scope: `.vue` files outside a narrowed scope keep the JavaScript baseline in
  a JavaScript project, or the typed baseline with retired JavaScript-only rules in a TypeScript
  project, without Vue plugin rules or macro globals.
- **Module kind.** `.mjs` is always ESM and `.cjs` is always CommonJS. Ambiguous `.js`, `.jsx`,
  `.ts` and `.tsx` files are CommonJS only when the owning manifest declares `"type": "commonjs"`;
  otherwise they use the ESM selection.
- **Next.js route exception.** The route export exception applies only at the intersection of active
  React, active Next.js, and `**/app/**/{page,layout,route}.{jsx,tsx}` paths. Custom React or Next.js
  scopes still combine with the other scopes as an intersection, so the exception is preserved
  inside that intersection and does not leak to ordinary components.
- **Runner overlap and split.** Conventional tests keep both active runners on their default scopes,
  so both reviewed runner inventories overlap until the suites are explicitly split. Each runner's
  `files` replaces only that runner's scope.
- **Test nesting exception.** `max-nested-callbacks` is disabled after language baselines on
  conventional tests and on the union of files selected by active runner scopes, including custom
  replacement globs. Runner rule blocks keep their own replacement scopes; ordinary files outside
  those scopes keep the baseline selection.

## Ignores

The package keeps a local default ignore list adapted from
[`@antfu/eslint-config` v9.5.1 `GLOB_EXCLUDE`](https://github.com/antfu/eslint-config/blob/v9.5.1/src/globs.ts),
with the versioned source URL recorded in a comment. Array inputs extend the defaults; a callback
receives a fresh copy of the defaults and returns the replacement list.

```ts
// Extend the defaults.
export default oxlint({ ignores: ['generated/**'] })

// Replace the defaults; `originals` is a fresh copy.
export default oxlint({
  ignores: originals => originals.filter(pattern => pattern !== '**/dist'),
})
```

Repository `.gitignore` discovery stays with Oxlint's native handling during file discovery; the
package does not run a second Git ignore parser. See the
[Oxlint ignore files reference](https://oxc.rs/docs/guide/usage/linter/ignore-files.html#default-ignores).

## Override Precedence

Rule selections layer from low to high precedence:

1. Built-in selected rules and conditions from the approved inventory.
2. Top-level `overrides[block]` keyed by a short `BlockName`.
3. Block-level `<block>.overrides` (merged after top-level overrides).
4. TypeScript semantic overrides through `typescript.overridesTypeAware`.
5. Extra `userConfigs` appended after the built-in blocks.
6. Composer edits on the returned value.

The `jsx` key aliases `lumirelle/jsx-a11y`, and `jsx.a11y.overrides` addresses the same accessibility
block as `overrides.jsx`. Disabled targets stay disabled and do not receive their overrides. Rule
entries use native Oxlint IDs, severities and options.

```ts
// oxlint.config.ts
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

The primary named blocks are `lumirelle/type-aware`, `lumirelle/javascript`, `lumirelle/typescript`,
`lumirelle/jsx-a11y`, `lumirelle/react`, `lumirelle/nextjs`, `lumirelle/vue`, `lumirelle/node`,
`lumirelle/jest` and `lumirelle/vitest`.

Conditional blocks are also emitted and addressable: `lumirelle/ignores`, `lumirelle/base`,
`lumirelle/javascript/esm`, `lumirelle/typescript/esm`, `lumirelle/typescript/vue`,
`lumirelle/node/commonjs`, `lumirelle/react/routes` and `lumirelle/tests`. `lumirelle/type-aware` is
emitted only when at least one of `typeAware` or `typeCheck` is explicitly supplied.

## Composition

The Composer comes from
[`@oxlint-flat-config/composer`](https://github.com/liangmiQwQ/oxlint-flat-config/tree/main/packages/composer)
and supports `append`, `prepend`, `insertBefore`, `insertAfter`, `override`, `replace`, `remove`,
`overrideRules` and `removeRules`.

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

Composer operations act on the resulting named block sequence according to the requested operation.
Appended user configurations and Composer edits sit after the factory's override layers; changes
made after evaluation do not rewrite the shared root registry record used for nested semantic
selection.
