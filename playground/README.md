# Playground

Choose an example that matches your project. Each directory includes an `oxlint.config.ts`
you can adapt and a `package.json` that shows which dependencies enable each set of rules.

| Example                              | What to Look For                                                           |
| ------------------------------------ | -------------------------------------------------------------------------- |
| [Astro](./astro/README.md)           | How Oxlint checks frontmatter and scripts on the same page                 |
| [JavaScript](./javascript/README.md) | How a nested package switches `.js` files from ES module to CommonJS rules |
| [Monorepo](./monorepo/README.md)     | How packages share a type-aware setting but use different test runners     |
| [Next.js](./next/README.md)          | Why a route can export `metadata` while a regular component can't          |
| [Node.js](./node/README.md)          | How the default Node.js rules work alongside Jest                          |
| [React](./react/README.md)           | How to limit React, JSX accessibility, and Jest rules to specific files    |
| [Svelte](./svelte/README.md)         | Which parts of a Svelte component Oxlint checks                            |
| [TypeScript](./typescript/README.md) | How to enable type-aware linting with `tsrs`                               |
| [Vue](./vue/README.md)               | How to check JavaScript and TypeScript components in the same project      |

## Running an Example

Run these commands from the repository root:

```sh
mise run play       # Lint all examples
mise run play react # Lint the React example
```

The task builds `@lumirelle/linter-config` and the monorepo's package declarations before
running Oxlint from each example's directory. It treats warnings as errors.

To see which mistakes the rules catch, browse the [test fixtures](../test/fixtures/stacks/).
The examples themselves should pass without warnings or errors.
