# Playground

The playground contains the native Stack examples and the surviving Oxlint consumer examples
runnable while the Stack set is completed incrementally.

## Legacy Examples

| Example                                      | Simulates                                                                                      |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`oxlint/next`](./oxlint/next/README.md)     | A Next.js App Router project, no starter counterpart                                           |
| [`oxlint/nuxt`](./oxlint/nuxt/README.md)     | [`lumirelle/starter-nuxt`](https://github.com/lumirelle/starter-nuxt), a Nuxt application      |
| [`oxlint/react`](./oxlint/react/README.md)   | A Vite-style React single-page application, no starter counterpart                             |
| [`oxlint/vue`](./oxlint/vue/README.md)       | A Vite-style Vue single-page application, no starter counterpart                               |
| [`oxlint/webext`](./oxlint/webext/README.md) | [`lumirelle/starter-webext`](https://github.com/lumirelle/starter-webext), a browser extension |

## Stack Examples

| Stack                                  | Demonstrates                                                                              |
| -------------------------------------- | ----------------------------------------------------------------------------------------- |
| [`javascript`](./javascript/README.md) | Vanilla ESM and CommonJS module kinds, explicit extensions and nearest-manifest semantics |
| [`typescript`](./typescript/README.md) | TypeScript declarations, `tsconfig.json` and semantic checks with the `tsrs` backend      |
| [`node`](./node/README.md)             | Node.js scripts and a detected Jest suite                                                 |
| [`monorepo`](./monorepo/README.md)     | Private workspace detection, nested configs, runner split and declaration builds          |

## Running an Example

```sh
mise run play next           # one legacy stack
mise run play oxlint/next    # one flavor-qualified legacy example
mise run play --all          # every legacy example
```

The task depends on `mise run build`, because each example's `oxlint.config.ts` imports the built
public Root entry of `@lumirelle/linter-config`.

## Layout

Each legacy example is a directory under `playground/<flavor>/<stack>/` with a private
`package.json`, an `oxlint.config.ts` importing the public package, a `tsconfig.json`, a minimal
representative source tree and a README. Each native Stack example is a directory
`playground/<stack>/` carrying a `package.json` and an `oxlint.config.ts`; nested configs and package
manifests live inside the Stack where the example demonstrates them.

The shared catalog in [`stacks.ts`](./stacks.ts) discovers the native Stack names, and the harness in
[`stack-harness.ts`](./stack-harness.ts) lints each clean example with real Oxlint from its own
directory. The supported Stack names are `astro`, `javascript`, `monorepo`, `next`, `node`, `react`,
`svelte`, `typescript` and `vue`.

```sh
mise run play:stacks            # Lint every registered Stack example
mise run play:stacks typescript # Lint one registered Stack
```
