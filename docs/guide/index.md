# Getting Started

Lumirelle's Oxlint, Oxfmt and TypeScript configurations.

> [!CAUTION]
> This major version is still in alpha testing. Its API and default options may change.
>
> If you run into a problem, please [open an issue](https://github.com/lumirelle/code-style/issues/new/choose) or submit a pull request.

## Quick Start

This package requires `oxlint >=1.98.0` and `oxfmt >=0.64.0`. The TypeScript configs require
optional `typescript >=7.1.0`.

Install the package, Oxlint, and Oxfmt as development dependencies:

```sh
nub add -D @lumirelle/code-style oxlint oxfmt
# Or use pnpm
pnpm add -D @lumirelle/code-style oxlint oxfmt
# Or use npm
npm install -D @lumirelle/code-style oxlint oxfmt
```

### Oxlint Setup

Create `oxlint.config.ts` in your project root:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint()
```

Run `oxlint` from the project root.

The factory reads the nearest `package.json` to decide
which rules to enable. For example, if your project lists `react` and `vitest` as `dependencies` or `devDependencies`, Oxlint will checks React components and Vitest tests without any extra configuration.

### Oxfmt Setup

Create `oxfmt.config.ts` in your project root:

```ts
import { oxfmt } from '@lumirelle/code-style'

export default oxfmt()
```

### Optional: TypeScript Setup

> [!Note]
> If you are using this package for a legacy JavaScript project, you can just skip the TypeScript setup.

Extend one of the shared TypeScript configs in your `tsconfig.json`:

```json
{
  "extends": "@lumirelle/code-style/ts"
}
```

Use `@lumirelle/code-style/vue` for Vue applications or `@lumirelle/code-style/react` for React
applications. The TypeScript configs require `typescript >=7.1.0`.

## Next Steps

- [Configuration](./configuration.md) shows how to override individual rules, change file patterns,
  and ignore generated files.
- [TypeScript Config](./typescript.md) explains the shared `tsconfig.json` fragments.
- [Type-Aware Linting](./type-aware.md) explains how to enable checks that need type information
  and how to share that setting across a workspace.
- [Components](./components.md) covers which parts of Vue, Svelte, and Astro files Oxlint checks.
- [CLI and Editors](./usage.md) explains how to run Oxlint from different directories, configure
  your editor, and use Oxfmt alongside Oxlint.
- [Migrating from `@lumirelle/linter-config`](./migrating-from-linter-config.md) walks you through
  upgrading from the previous linter configuration.
- [Migrating from `@lumirelle/tsconfig`](./migrating-from-tsconfig.md) explains how to move from the
  standalone TypeScript config package.

For complete projects you can run locally, browse the
[playground](https://github.com/lumirelle/code-style/blob/main/playground/README.md).
