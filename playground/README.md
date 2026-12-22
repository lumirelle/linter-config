# Playground

The playground keeps the surviving Oxlint consumer examples runnable while the native Stack examples
are added incrementally.

| Example                                                | Simulates                                                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| [`oxlint/next`](./oxlint/next/README.md)               | A Next.js App Router project, no starter counterpart                                                       |
| [`oxlint/nuxt`](./oxlint/nuxt/README.md)               | [`lumirelle/starter-nuxt`](https://github.com/lumirelle/starter-nuxt), a Nuxt application                  |
| [`oxlint/react`](./oxlint/react/README.md)             | A Vite-style React single-page application, no starter counterpart                                         |
| [`oxlint/ts`](./oxlint/ts/README.md)                   | [`antfu/starter-ts`](https://github.com/antfu/starter-ts), a TypeScript library                            |
| [`oxlint/ts-monorepo`](./oxlint/ts-monorepo/README.md) | [`lumirelle/starter-ts-monorepo`](https://github.com/lumirelle/starter-ts-monorepo), a TypeScript monorepo |
| [`oxlint/vue`](./oxlint/vue/README.md)                 | A Vite-style Vue single-page application, no starter counterpart                                           |
| [`oxlint/webext`](./oxlint/webext/README.md)           | [`lumirelle/starter-webext`](https://github.com/lumirelle/starter-webext), a browser extension             |

## Running an Example

```sh
mise run play ts             # one stack
mise run play oxlint/ts      # one flavor-qualified example
mise run play --all          # every example
```

The task depends on `mise run build`, because each example's `oxlint.config.ts` imports the built
public Root entry of `@lumirelle/linter-config`.

## Layout

Each example is a directory under `playground/<flavor>/<stack>/` with a private `package.json`, an
`oxlint.config.ts` importing the public package, a `tsconfig.json`, a minimal representative source
tree and a README.

## Stack Examples

The native Stack set registers as directories `playground/<stack>/` carrying a `package.json` and an
`oxlint.config.ts`, independently of the `<flavor>/<stack>` directories. The shared catalog in
[`stacks.ts`](./stacks.ts) discovers those Stack names, and the harness in
[`stack-harness.ts`](./stack-harness.ts) lints each clean example with real Oxlint from its own
directory. The supported Stack names are `astro`, `javascript`, `monorepo`, `next`, `node`, `react`,
`svelte`, `typescript` and `vue`.

```sh
mise run play:stacks            # Lint every registered Stack example
mise run play:stacks typescript # Lint one registered Stack
```
