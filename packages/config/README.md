# @lumirelle/code-style

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![Codecov][codecov-src]][codecov-href]
[![License][license-src]][license-href]

Lumirelle's opinionated code style configuration for Oxlint, Oxfmt and TypeScript.

> [!CAUTION]
> This major version is still in alpha testing. Its API and default options may change.
>
> If you run into a problem, please open an issue or submit a pull request.

## Install

This package requires `oxlint >=1.98.0` and `oxfmt >=0.64.0`. The TypeScript configs require
optional `typescript >=7.1.0`.

```sh
nub add -D @lumirelle/code-style oxlint oxfmt
# Or use pnpm
pnpm add -D @lumirelle/code-style oxlint oxfmt
# Or use npm
npm install -D @lumirelle/code-style oxlint oxfmt
```

## Usage

### Oxlint

Create `oxlint.config.ts` in your project root:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint()
```

Run `oxlint` or `oxlint --fix` from the project root.

To use type-aware linting, install `tsrs` (recommended) or `oxlint-tsgolint`
and enable `typeAware` in the root config:

```sh
nub add -D tsrs
# Or use pnpm
pnpm add -D tsrs
# Or use npm
npm install -D tsrs
```

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  typeAware: true,
  typeCheck: true, // Omit this if you run the TypeScript compiler separately.
})
```

### Oxfmt

Create `oxfmt.config.ts` in your project root:

```ts
import { oxfmt } from '@lumirelle/code-style'

export default oxfmt()
```

Run `oxfmt --check` or `oxfmt` from the project root.

If you use both these two tools, it's highly recommended to run `oxlint --fix` before `oxfmt`.

### TypeScript

Extend one of the shared TypeScript configs from your `tsconfig.json`:

```json
{
  "extends": "@lumirelle/code-style/ts"
}
```

See [TypeScript Configuration](#typescript-configuration), the
[examples](https://github.com/lumirelle/code-style/tree/main/packages/config/examples), and the
[TypeScript Config guide][docs-typescript].

## Oxlint Configuration

The factory looks for the nearest `package.json` starting in the directory that contains
`oxlint.config.ts`. It enables rules based on the packages listed in `dependencies` and
`devDependencies`:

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

To override detection, set the corresponding option to `true` or pass an options object to enable
the rules. Set it to `false` to disable them. You can customize JavaScript rules but cannot disable
the entire set.

See the [configuration guide][docs-configuration] for file patterns, ignores, and overrides.
The [components guide][docs-components] explains which parts of Vue, Svelte, and Astro files
Oxlint checks. For workspace and editor setup, see [CLI and Editors][docs-usage].
If you're upgrading from the previous major version (`@lumirelle/linter-config@0.1.x`), start with
[Migrating from `@lumirelle/linter-config`][docs-migration].

### Type-Aware Linting

`typeAware` and `typeCheck` are root-only options. [Oxlint reports an error][oxlint-nested] if either
is set in a nested config, even when set to `false`.

If you use this package in a nested config, you must to use this package in the root config too: Some rules are
dynamically enabled/disabled based on the type aware linting status, the config factor
of this package records the type-aware setting on `globalThis` in Oxlint's JavaScript runtime. Oxlint must load
the root config first so nested configs can select the same rules.

### Composition and Overrides

Use `overrides` to change individual rules. The factory returns a
[Composer](https://github.com/liangmiQwQ/oxlint-flat-config/tree/main/packages/composer)
so you can edit a named block or append rules for specific files:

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

### Examples

The [playground][playground] includes nine examples, from a JavaScript project to a monorepo
that uses both Jest and Vitest. Run these commands from the repository root:

```sh
mise run play       # Lint all examples
mise run play react # Lint the React example
```

## Oxfmt Configuration

The factory is just a wrapper with some default options setup for `defineConfig` of `oxfmt`.

See the [configuration guide][docs-configuration] for file patterns, ignores, and overrides.
The [components guide][docs-components] explains which parts of Vue, Svelte, and Astro files
Oxlint checks. For workspace and editor setup, see [CLI and Editors][docs-usage].

## TypeScript Configuration

| Config                        | Use For                            | Notes                                                                                                                                                                    |
| ----------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@lumirelle/code-style/ts`    | TypeScript projects                | Shared strict defaults.                                                                                                                                                  |
| `@lumirelle/code-style/vue`   | Vue applications built with Vite   | Sets `jsx` to `preserve`, `jsxImportSource` to `vue`, limits `lib` to `ES2022` and `DOM`, and configures `@vue/content-mapper` for `.vue` and VitePress `.vue.md` files. |
| `@lumirelle/code-style/react` | React applications built with Vite | Sets `jsx` to `react-jsx` and limits `lib` to `ES2022` and `DOM`.                                                                                                        |

The `vue` and `react` configs assume [Vite](https://vitejs.dev/) to build applications, so they
align the language level with [Vite's default build target](https://vite.dev/config/build-options.html#build-target).

The `vue` config enables `@vue/content-mapper` for `.vue` files. Run `tsc` or `tsrs` with
`--runExternalCode` to enable content mappers.

### Migrating from `@lumirelle/tsconfig`

The standalone `@lumirelle/tsconfig` package has been merged into `@lumirelle/code-style`.
Replace the dependency:

```sh
nub remove -D @lumirelle/tsconfig
nub add -D @lumirelle/code-style
```

If you use pnpm, run `pnpm remove` and `pnpm add` with the same package names. For npm, use
`npm uninstall` and `npm install`.

Then update each `extends` field:

| Previous                    | Replace With                  |
| --------------------------- | ----------------------------- |
| `@lumirelle/tsconfig/ts`    | `@lumirelle/code-style/ts`    |
| `@lumirelle/tsconfig/vue`   | `@lumirelle/code-style/vue`   |
| `@lumirelle/tsconfig/react` | `@lumirelle/code-style/react` |

Keep the rest of each `tsconfig.json`, such as `compilerOptions`, `include`, `exclude` and project
references. See [Migrating from `@lumirelle/tsconfig`][docs-migration-tsconfig] for the full
instructions.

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

[npm-version-src]: https://img.shields.io/npm/v/@lumirelle/code-style?style=flat&colorA=18181B&colorB=F0DB4F
[npm-version-href]: https://npmjs.com/package/@lumirelle/code-style
[npm-downloads-src]: https://img.shields.io/npm/dm/@lumirelle/code-style?style=flat&colorA=18181B&colorB=F0DB4F
[npm-downloads-href]: https://npmjs.com/package/@lumirelle/code-style
[bundle-src]: https://img.shields.io/bundlephobia/minzip/@lumirelle/code-style?style=flat&colorA=18181B&colorB=F0DB4F&label=minzip
[bundle-href]: https://bundlephobia.com/result?p=@lumirelle/code-style
[jsdocs-src]: https://img.shields.io/badge/jsdocs-reference-080f12?style=flat&colorA=18181B&colorB=F0DB4F
[jsdocs-href]: https://www.jsdocs.io/package/@lumirelle/code-style
[codecov-src]: https://img.shields.io/codecov/c/gh/lumirelle/code-style/main?style=flat&colorA=18181B&colorB=F0DB4F
[codecov-href]: https://codecov.io/gh/lumirelle/code-style
[license-src]: https://img.shields.io/github/license/lumirelle/code-style.svg?style=flat&colorA=18181B&colorB=F0DB4F
[license-href]: https://github.com/lumirelle/code-style/blob/main/LICENSE.md

<!-- Repository links: absolute, so this README resolves from both the repository root and packages/config/ -->

[playground]: https://github.com/lumirelle/code-style/blob/main/playground/README.md
[docs-configuration]: https://lumirelle.github.io/code-style/guide/configuration
[docs-components]: https://lumirelle.github.io/code-style/guide/components
[docs-usage]: https://lumirelle.github.io/code-style/guide/usage
[docs-migration]: https://lumirelle.github.io/code-style/guide/migrating-from-linter-config
[docs-migration-tsconfig]: https://lumirelle.github.io/code-style/guide/migrating-from-tsconfig
[docs-typescript]: https://lumirelle.github.io/code-style/guide/typescript
[oxlint-nested]: https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect
