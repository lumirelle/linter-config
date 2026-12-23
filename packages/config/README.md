# @lumirelle/linter-config

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![Codecov][codecov-src]][codecov-href]
[![License][license-src]][license-href]

Lumirelle's opinionated Oxlint configuration, designed for use with Oxfmt.

> [!CAUTION]
> This major version is still in alpha testing. Its API and default rules may change.

If you encounter any problem, please just feel free to open an issue or pull request!

## Install

```sh
nub add -D @lumirelle/linter-config oxlint@^1.98.0
# Or PNPM
pnpm add -D @lumirelle/linter-config oxlint@^1.98.0
# Or NPM
npm install -D @lumirelle/linter-config oxlint@^1.98.0
```

Type-aware semantic linting is opt-in. Install `tsrs` (recommended) or `oxlint-tsgolint` alongside
Oxlint and enable it in the root config:

```json
{
  "devDependencies": {
    "oxlint": "...",
    "tsrs": "..."
  }
}
```

```ts
import oxlint from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
})
```

## Usage

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
  typeCheck: true, // Only when you want to perform type checking while linting, instead of running tsrs/tsc separately.
})
```

## Configuration

The factory will detect the dependencies from the nearest `package.json` relative to the calling
configuration file, this determines which modules will be automatically enabled:

- **JavaScript** is always active and cannot be disabled.
- **TypeScript** activates from `typescript` or `@typescript/native-preview`.
- **React** activates from `react` or `react-dom`; **Next.js** from `next`; **Vue** from `vue`.
- **Jest** activates from `jest`; **Vitest** from `vitest`.
- **Node** is on by default.
- **JSX** activates from `react` or `vue`.
  - **JSX accessibility** is on by default.
- Each module can be disabled by passing `false` (except for **javascript**) or enabled by passing
  `true` or an object of options.

See the [configuration guide][docs-configuration] for activation, toggles, scopes, ignores, override
precedence and composition, [components][docs-components] for Vue, Svelte and Astro limits,
[CLI and editors][docs-usage] for discovery, invocation and formatting handoff, and the
[direct migration guide][docs-migration] for moving from the previous major version.

### Type-Aware Linting

`typeAware` and `typeCheck` are root-only options; [Oxlint reports an error][oxlint-nested] if either
is set in a nested config, even when set to `false`.

If you are using this package in the nested Oxlint config, you must use this package in the root
config too. The config factory records the type-aware setting on `globalThis` in Oxlint's JavaScript
runtime; nested configs use that record to select type-aware-only rules.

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

## Examples

[`playground/`][playground] holds nine runnable Stack examples: Astro, JavaScript, Monorepo,
Next.js, Node.js, React, Svelte, TypeScript and Vue. Each Stack imports the built Root entry, ships
its own manifest and configuration, and lints clean through the shared Stack harness.

```sh
mise run play:stacks       # Lint every registered Stack example
mise run play:stacks react # Lint one registered Stack
```

See the [playground index][playground] for the layout and the projects each Stack simulates.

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
[docs-configuration]: https://github.com/lumirelle/linter-config/blob/main/docs/guide/configuration.md
[docs-components]: https://github.com/lumirelle/linter-config/blob/main/docs/guide/components.md
[docs-usage]: https://github.com/lumirelle/linter-config/blob/main/docs/guide/usage.md
[docs-migration]: https://github.com/lumirelle/linter-config/blob/main/docs/guide/migration.md
[oxlint-nested]: https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect
