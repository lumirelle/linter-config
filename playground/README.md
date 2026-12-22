# Playground

The playground keeps the surviving Oxlint Flavor examples runnable and ships the native Stack
examples that replace the Flavor matrix incrementally.

## Flavor Examples

| Example                                      | Simulates                                                                                      |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`oxlint/nuxt`](./oxlint/nuxt/README.md)     | [`lumirelle/starter-nuxt`](https://github.com/lumirelle/starter-nuxt), a Nuxt application      |
| [`oxlint/webext`](./oxlint/webext/README.md) | [`lumirelle/starter-webext`](https://github.com/lumirelle/starter-webext), a browser extension |

## Native Stack Examples

The native Stack set registers as directories `playground/<stack>/` carrying a `package.json` and an
`oxlint.config.ts`, independently of the `<flavor>/<stack>` directories. The shared catalog in
[`stacks.ts`](./stacks.ts) discovers those Stack names, and the harness in
[`stack-harness.ts`](./stack-harness.ts) lints each clean example with real Oxlint from its own
directory. Intentional diagnostics live outside the clean examples under `test/fixtures/stacks/` and
are exercised by the Stack tests.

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
mise run play nuxt          # Print one surviving Flavor stack
mise run play oxlint/nuxt   # Print one flavor-qualified example
mise run play --all         # Print every surviving Flavor example
mise run play:stacks        # Lint every registered Stack example
mise run play:stacks react  # Lint one registered Stack
```

The tasks depend on `mise run build`, because each example's `oxlint.config.ts` imports the built
public Root entry of `@lumirelle/linter-config`.

## Layout

Each Flavor example is a directory under `playground/<flavor>/<stack>/` with a private
`package.json`, an `oxlint.config.ts` importing the public package, a `tsconfig.json`, a minimal
representative source tree and a README.

Each Stack example is a directory under `playground/<stack>/` with a private `package.json`, an
`oxlint.config.ts` importing the public package, representative clean sources, a README, and
intentional failure fixtures kept in the test suite rather than the clean example tree. Nested
configs and package manifests live inside the Stack where the example demonstrates them.
