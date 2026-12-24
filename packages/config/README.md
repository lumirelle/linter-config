# @lumirelle/linter-config

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![Codecov][codecov-src]][codecov-href]
[![License][license-src]][license-href]

Lumirelle's opinionated Oxlint and Oxfmt configurations.

> [!CAUTION]
> This major version is still in alpha testing. Its API and default rules may change.
>
> If you run into a problem, please open an issue or submit a pull request.

## Install

Both `oxlint >=1.98.0` and `oxfmt >=0.64.0` are required peers. The package exports its
factories by name only.

```sh
nub add -D @lumirelle/linter-config oxlint@^1.98.0 oxfmt
# Or use pnpm
pnpm add -D @lumirelle/linter-config oxlint@^1.98.0 oxfmt
# Or use npm
npm install -D @lumirelle/linter-config oxlint@^1.98.0 oxfmt
```

## Usage

Create `oxlint.config.ts` in your project root:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/linter-config'

export default oxlint()
```

Run `oxlint .` from the project root. To use type-aware linting, install `tsrs` (recommended)
or `oxlint-tsgolint` and enable `typeAware` in the root config:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
  typeCheck: true, // Omit this if you run the TypeScript compiler separately.
})
```

Create `oxfmt.config.ts` alongside `oxlint.config.ts`:

```ts
import { oxfmt } from '@lumirelle/linter-config'

export default oxfmt()
```

Run `oxlint --fix` before `oxfmt --write`. The two factories share default exclusions.
Use `ignorePatterns` in `oxfmt()` to append patterns or pass a callback to replace the list.

## Oxlint Configuration

The factory looks for the nearest `package.json` starting in the directory that contains
`oxlint.config.ts`. It enables rules based on the packages listed in `dependencies` and
`devDependencies`:

| Rules      | Direct dependencies                          |
| ---------- | -------------------------------------------- |
| TypeScript | `typescript` or `@typescript/native-preview` |
| React      | `react` or `react-dom`                       |
| Next.js    | `next`                                       |
| Vue        | `vue`                                        |
| Jest       | `jest`                                       |
| Vitest     | `vitest`                                     |

The factory always enables JavaScript rules. It enables Node.js rules by default and JSX
accessibility rules when either React or Vue is enabled.

To override detection, set the corresponding option to `true` or pass an options object to enable
the rules. Set it to `false` to disable them. You can customize JavaScript rules but cannot disable
the entire set.

See the [configuration guide][docs-configuration] for file patterns, ignores, and overrides.
The [components guide][docs-components] explains which parts of Vue, Svelte, and Astro files
Oxlint checks. For workspace and editor setup, see [CLI and Editors][docs-usage].
If you're upgrading from the previous major version, start with the [migration guide][docs-migration].

### Type-Aware Linting

`typeAware` and `typeCheck` are root-only options; [Oxlint reports an error][oxlint-nested] if either
is set in a nested config, even when set to `false`.

If you use this package in a nested config, use it in the root config too. The factory
records the type-aware setting on `globalThis` in Oxlint's JavaScript runtime. Oxlint must load
the root config first so nested configs can select the same rules.

## Composition and Overrides

Use `overrides` to change individual rules. The factory also returns a
[Composer](https://github.com/liangmiQwQ/oxlint-flat-config/tree/main/packages/composer)
so you can edit a named block or append rules for specific files:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/linter-config'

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

The [playground][playground] includes nine examples, from a JavaScript project to a monorepo
that uses both Jest and Vitest. Run these commands from the repository root:

```sh
mise run play       # Lint all examples
mise run play react # Lint the React example
```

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
