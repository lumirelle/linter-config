# Getting Started

Lumirelle's opinionated Oxlint configuration works with Oxfmt and picks up the frameworks and
test runners you already use.

> [!CAUTION]
> This major version is still in alpha testing. Its API and default rules may change.

## Quick Start

Install the package and Oxlint as development dependencies:

```sh
nub add -D @lumirelle/linter-config oxlint@^1.98.0
# Or use pnpm
pnpm add -D @lumirelle/linter-config oxlint@^1.98.0
# Or use npm
npm install -D @lumirelle/linter-config oxlint@^1.98.0
```

Create `oxlint.config.ts` in your project root:

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint()
```

Run `oxlint .` from the project root. The factory reads the nearest `package.json` to decide
which rules to enable. For example, if your project lists `react` and `vitest` as dependencies,
Oxlint checks React components and Vitest tests without any extra configuration.

## Next Steps

- [Configuration](./configuration.md) shows how to override individual rules, change file patterns,
  and ignore generated files.
- [Type-Aware Linting](./type-aware.md) explains how to enable checks that need type information
  and how to share that setting across a workspace.
- [Components](./components.md) covers which parts of Vue, Svelte, and Astro files Oxlint checks.
- [CLI and Editors](./usage.md) explains how to run Oxlint from different directories, configure
  your editor, and use Oxfmt alongside Oxlint.
- [Migration](./migration.md) walks you through upgrading from the previous major version.

For complete projects you can run locally, browse the
[playground](https://github.com/lumirelle/linter-config/blob/main/playground/README.md).
