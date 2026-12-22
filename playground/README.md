# Playground

The playground keeps the native Stack examples and the surviving Oxlint consumer examples runnable.

| Example                                                | Simulates                                                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| [`astro`](./astro/README.md)                           | An Astro page with frontmatter and eligible `<script>` regions                                             |
| [`svelte`](./svelte/README.md)                         | A Svelte component with a native `<script>` region                                                         |
| [`vue`](./vue/README.md)                               | A Vite-style Vue single-page application with JS/TS components and Vitest, no starter counterpart          |
| [`oxlint/next`](./oxlint/next/README.md)               | A Next.js App Router project, no starter counterpart                                                       |
| [`oxlint/nuxt`](./oxlint/nuxt/README.md)               | [`lumirelle/starter-nuxt`](https://github.com/lumirelle/starter-nuxt), a Nuxt application                  |
| [`oxlint/react`](./oxlint/react/README.md)             | A Vite-style React single-page application, no starter counterpart                                         |
| [`oxlint/ts`](./oxlint/ts/README.md)                   | [`antfu/starter-ts`](https://github.com/antfu/starter-ts), a TypeScript library                            |
| [`oxlint/ts-monorepo`](./oxlint/ts-monorepo/README.md) | [`lumirelle/starter-ts-monorepo`](https://github.com/lumirelle/starter-ts-monorepo), a TypeScript monorepo |
| [`oxlint/webext`](./oxlint/webext/README.md)           | [`lumirelle/starter-webext`](https://github.com/lumirelle/starter-webext), a browser extension             |

## Running an Example

```sh
mise run play:stacks vue    # lint one native Stack
mise run play:stacks        # lint every registered Stack
mise run play ts            # print one legacy stack's flavors
mise run play oxlint/ts     # print one flavor-qualified legacy example
mise run play --all         # print every legacy example
```

Each example's `oxlint.config.ts` imports the built public Root entry of `@lumirelle/linter-config`, so the tasks depend on `mise run build`.

## Layout

Native Stack examples are directories under `playground/<stack>/` with a private `package.json`, an `oxlint.config.ts` importing the public package, representative clean sources and a README. The surviving legacy consumer examples use `playground/<flavor>/<stack>/` with their own `package.json`, `oxlint.config.ts`, `tsconfig.json`, minimal source tree and README.

## Stack Examples

The native Stack set registers as directories `playground/<stack>/` carrying a `package.json` and an `oxlint.config.ts`, independently of the `<flavor>/<stack>` directories. The shared catalog in [`stacks.ts`](./stacks.ts) discovers those Stack names, and the harness in [`stack-harness.ts`](./stack-harness.ts) lints each clean example with real Oxlint from its own directory. Intentional diagnostics live outside the clean examples under `test/fixtures/stacks/` and are exercised by the Stack tests. The supported Stack names are `astro`, `javascript`, `monorepo`, `next`, `node`, `react`, `svelte`, `typescript` and `vue`.

```sh
mise run play:stacks            # Lint every registered Stack example
mise run play:stacks typescript # Lint one registered Stack
```
