# Playground

The playground ships nine native Stack examples. Each Stack is a directory `playground/<stack>/`
carrying a private `package.json`, an `oxlint.config.ts` importing the built public Root entry,
representative clean sources and a README. Intentional diagnostics live outside the clean examples
under `test/fixtures/stacks/` and are exercised by the Stack tests.

The shared catalog in [`stacks.ts`](./stacks.ts) discovers the Stack directories, the harness in
[`stack-harness.ts`](./stack-harness.ts) lints each clean example with real Oxlint from its own
directory, and [`run-stacks.ts`](./run-stacks.ts) runs the `play` and `play:stacks` tasks.

## Stack Examples

| Stack                                  | Demonstrates                                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| [`astro`](./astro/README.md)           | Astro frontmatter and eligible `<script>` regions under the JavaScript baseline                                                                 |
| [`javascript`](./javascript/README.md) | Vanilla ESM and CommonJS module kinds, explicit extensions and nearest-manifest semantics                                                       |
| [`monorepo`](./monorepo/README.md)     | Private workspace detection, nested configs, runner split and declaration builds                                                                |
| [`next`](./next/README.md)             | Next.js App Router routes with allowed exports, custom React and Next.js scopes, ordinary component checks and a manifest-detected Vitest suite |
| [`node`](./node/README.md)             | Node.js scripts and a detected Jest suite                                                                                                       |
| [`react`](./react/README.md)           | React TSX and accessibility checks, custom React, accessibility and Jest scopes and a Jest suite                                                |
| [`svelte`](./svelte/README.md)         | Svelte native `<script>` extraction under the JavaScript baseline                                                                               |
| [`typescript`](./typescript/README.md) | TypeScript declarations, `tsconfig.json` and semantic checks with the `tsrs` backend                                                            |
| [`vue`](./vue/README.md)               | Vue scripts, script-setup macro globals, narrowed Vue scopes and a Vitest suite                                                                 |

The supported Stack names are `astro`, `javascript`, `monorepo`, `next`, `node`, `react`, `svelte`,
`typescript` and `vue`.

## Running an Example

```sh
mise run play typescript   # Print one Stack's Oxlint configuration
mise run play --all        # Print every Stack's Oxlint configuration
mise run play:stacks       # Lint every registered Stack example
mise run play:stacks react # Lint one registered Stack
```

The tasks depend on `mise run build`, because each example's `oxlint.config.ts` imports the built
public Root entry of `@lumirelle/linter-config`. The repository `mise run build` also builds the
monorepo example declarations before `mise run play:stacks` consumes that example.

## Layout

Each Stack example is a directory `playground/<stack>/` with a private `package.json`, an
`oxlint.config.ts` importing the public Root entry, representative clean sources and a README.
Nested configs and package manifests live inside the Stack where the example demonstrates them.
