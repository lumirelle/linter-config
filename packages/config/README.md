# @lumirelle/linter-config

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![Codecov][codecov-src]][codecov-href]
[![License][license-src]][license-href]

Lumirelle's opinionated Oxlint configuration, designed for use with Oxfmt. Oxlint checks the code,
and Oxfmt owns formatting, so lint fixes and formatter output converge instead of fighting each
other.

An optional ESLint extension may be considered after this major release for concrete coverage gaps.
It is neither shipped nor required for this version.

> [!CAUTION]
> This major version is still in alpha testing. Its API and default rules may change.

## Install

```sh
nub add -D @lumirelle/linter-config oxlint
# Or PNPM
pnpm add -D @lumirelle/linter-config oxlint
# Or NPM
npm install -D @lumirelle/linter-config oxlint
```

`oxlint >=1.98.0` is a required peer dependency. The package has only two runtime dependencies, and
they stay internal: `oxlint-flat-config` and `@oxlint-flat-config/composer`.

Type-aware semantic linting is opt-in. Install `tsrs` (recommended) or `oxlint-tsgolint` alongside
Oxlint when you want semantic checks. The configuration does not detect a backend or activate
semantic linting from an installation.

## Usage

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
  typeCheck: true, // Only when compiler diagnostics are wanted.
})
```

The Root entry exports the factory as both the default export and the named `oxlint` export, along
with its public option and type declarations.

`oxlint(options?, ...userConfigs)` returns a thenable Composer of named native Oxlint blocks. Extra
configuration inputs are appended after the built-in blocks and accept nested arrays, falsy values
and awaitables.

## Configuration

The factory reads the nearest `package.json` relative to the calling configuration file and counts
direct `dependencies`, `devDependencies` and `peerDependencies`. It never uses the working directory
or workspace hoisting as project identity.

- **JavaScript** is always active and cannot be disabled.
- **TypeScript** activates from `typescript` or `@typescript/native-preview`, or an explicit boolean
  or option object. TypeScript keeps its own baseline and overrides instead of inheriting the
  JavaScript baseline.
- **React** activates from `react` or `react-dom`; **Next.js** from `next`; **Vue** from `vue`.
- **Jest** activates from `jest`; **Vitest** from `vitest`.
- **Node** rules are on by default and can be disabled with `node: false`. Browser and Node globals
  stay active regardless.
- **Accessibility** applies to JSX/TSX files by default when React or Vue is active. Configure
  `jsx.a11y` or disable it with `jsx: false`.
- Explicit booleans override detection, and an option object enables its target.
- **Type-aware backends** and `tsconfig` files never activate TypeScript or semantic linting.

The `javascript`, `typescript`, `jsx`, `react`, `nextjs`, `vue`, `node`, `jest`, `vitest` and
`typeAware`, `typeCheck`, `ignores` and `overrides` options are supported. `ignores` extends the
built-in list, or a callback receives a fresh copy and replaces it; repository `.gitignore` files
stay in Oxlint's native discovery. `files` replaces the complete scope of a module, including its
rules, globals, overrides and exceptions, for accessibility, React, Next.js, Vue, Jest and Vitest.

Override precedence runs from built-in selections and conditions through `overrides[block]`, then
module `<block>.overrides`, then `typescript.overridesTypeAware`, then appended native configurations
and finally Composer edits. Disabled targets stay disabled.

See the [configuration guide][docs-configuration] for activation, toggles, scopes, ignores, override
precedence and composition, [components][docs-components] for Vue, Svelte and Astro limits,
[CLI and editors][docs-usage] for discovery, invocation and formatting handoff, and the
[direct migration guide][docs-migration] for moving from the previous major version.

### Type-Aware Linting

`typeAware` and `typeCheck` are root-only options; Oxlint reports an error if either is set in a
nested config, even when set to `false`. Only `typeAware` selects conditional semantic rules. An
exact `--type-aware` token before `--` selects them for one CLI run without changing emitted
defaults, and `--type-check` never selects semantic rules.

For nested configs, use this package in the root config and set `typeAware` on the factory. The
factory records this setting on `globalThis` in Oxlint's JavaScript runtime. Nested configs use that
record to select rules, not to enable semantic linting. This requires a compatible registry protocol
and a shared JavaScript context.

The root config must evaluate first, and compatible package copies share the versioned registry
protocol. Native roots, isolated contexts, protocol mismatches, wrappers and later Composer or
editor changes have limits documented in the [type-aware guide][docs-type-aware] and the
[package native notes][native-notes]. See the
[Oxlint nested configuration reference][oxlint-nested] for root-only option validation.

## Composition and Overrides

The composer comes from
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

The primary named blocks are `lumirelle/type-aware`, `lumirelle/javascript`,
`lumirelle/typescript`, `lumirelle/jsx-a11y`, `lumirelle/react`, `lumirelle/nextjs`,
`lumirelle/vue`, `lumirelle/node`, `lumirelle/jest` and `lumirelle/vitest`. Conditional blocks such
as `lumirelle/ignores`, `lumirelle/base`, `lumirelle/javascript/esm`, `lumirelle/typescript/esm`,
`lumirelle/typescript/vue`, `lumirelle/node/commonjs`, `lumirelle/react/routes` and
`lumirelle/tests` are also addressable by the Composer.

## Examples

[`playground/`][playground] holds nine runnable Stack examples: Astro, JavaScript, Monorepo,
Next.js, Node.js, React, Svelte, TypeScript and Vue. Each Stack imports the built Root entry, ships
its own manifest and configuration, and lints clean through the shared Stack harness.

```sh
mise run play typescript   # Print one Stack's Oxlint configuration
mise run play --all        # Print every Stack's Oxlint configuration
mise run play:stacks       # Lint every registered Stack example
```

See the [playground index][playground] for the layout and the projects each Stack simulates, and the
[direct migration guide][docs-migration] for a tested path from the previous major version.

## Credits

- [`@oxlint-flat-config/composer`](https://github.com/liangmiQwQ/oxlint-flat-config/tree/main/packages/composer):
  Oxlint composer API.
- [`oxlint-flat-config`](https://github.com/liangmiQwQ/oxlint-flat-config): flat config helpers.
- [`@antfu/eslint-config`](https://github.com/antfu/eslint-config): the default ignore list and the
  original inspiration for this configuration's preferences.

## Sponsors

<p align="center">
  <a href="https://cdn.jsdelivr.net/gh/lumirelle/static/sponsors.svg">
    <img src='https://cdn.jsdelivr.net/gh/lumirelle/static/sponsors.svg' alt="Sponsors"/>
  </a>
</p>

## License

[MIT][license-href] License © [Lumirelle](https://github.com/lumirelle)

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/@lumirelle/linter-config?style=flat&colorA=18181B&colorB=F0DB4F
[npm-version-href]: https://npmjs.com/package/@lumirelle/linter-config
[npm-downloads-src]: https://img.shields.io/npm/dm/@lumirelle/linter-config?style=flat&colorA=18181B&colorB=F0DB4F
[npm-downloads-href]: https://npmjs.com/package/@lumirelle/linter-config
[bundle-src]: https://img.shields.io/bundlephobia/minzip/@lumirelle/linter-config?style=flat&colorA=18181B&colorB=F0DB4F&label=minzip
[bundle-href]: https://bundlephobia.com/result?p=@lumirelle/linter-config
[jsdocs-src]: https://img.shields.io/badge/jsdocs-reference-080f12?style=flat&colorA=18181B&colorB=F0DB4F
[jsdocs-href]: https://www.jsdocs.io/package/@lumirelle/linter-config
[codecov-src]: https://img.shields.io/codecov/c/gh/lumirelle/linter-config/main?style=flat&colorA=18181B&colorB=F0DB4F
[codecov-href]: https://codecov.io/gh/lumirelle/linter-config
[license-src]: https://img.shields.io/github/license/lumirelle/linter-config.svg?style=flat&colorA=18181B&colorB=F0DB4F
[license-href]: https://github.com/lumirelle/linter-config/blob/main/LICENSE.md

<!-- Repository links: absolute, so this README resolves from both the repository root and packages/config/ -->

[playground]: https://github.com/lumirelle/linter-config/blob/main/playground/README.md
[native-notes]: https://github.com/lumirelle/linter-config/blob/main/packages/config/src/native/README.md
[docs-configuration]: https://github.com/lumirelle/linter-config/blob/main/docs/guide/configuration.md
[docs-type-aware]: https://github.com/lumirelle/linter-config/blob/main/docs/guide/type-aware.md
[docs-components]: https://github.com/lumirelle/linter-config/blob/main/docs/guide/components.md
[docs-usage]: https://github.com/lumirelle/linter-config/blob/main/docs/guide/usage.md
[docs-migration]: https://github.com/lumirelle/linter-config/blob/main/docs/guide/migration.md
[oxlint-nested]: https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect
