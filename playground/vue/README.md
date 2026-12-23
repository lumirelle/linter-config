# Vue

This project mixes JavaScript and TypeScript components. The factory enables TypeScript and
Vitest rules because `package.json` lists `typescript` and `vitest` as direct dependencies.
The [config](./oxlint.config.ts) uses `vue.files` to limit Vue rules and compiler macros to
`src/App.vue`, `src/components/**/*.vue`, and `src/legacy/**/*.vue`.

## How the Rules Apply

- [`src/App.vue`](./src/App.vue) uses `<script setup lang="ts">`.
  [`GreetingCard.vue`](./src/components/GreetingCard.vue) shows how the Vue rules check
  typed props, events, and refs. You can use macros such as `defineProps` and `defineEmits`
  without importing them.
- [`LegacyCounter.vue`](./src/legacy/LegacyCounter.vue) uses JavaScript. Since the factory
  applies TypeScript rules to every `.vue` file in this project, it normally disables
  `no-undef` even in components written in JavaScript. The config restores `no-undef` for `src/legacy/**/*.vue`
  while keeping the Vue macros available.
- [`PlainPanel.vue`](./src/admin/PlainPanel.vue) falls outside `vue.files`. Oxlint still
  applies TypeScript rules, but Vue rules and compiler macros don't apply.
- [`src/counter.test.ts`](./src/counter.test.ts) tests [`src/counter.ts`](./src/counter.ts)
  with Vitest. Changing `vue.files` doesn't change which files Vitest rules apply to.

See [Components](../../docs/guide/components.md) for how Oxlint matches component paths
and which parts of a component it checks.

## Running the Example

From the repository root, lint the project and run the Vitest suite:

```sh
mise run play vue
cd playground/vue && nub run test
```

The [test fixture](../../test/fixtures/stacks/vue/diagnostics) shows how the same rules
behave inside and outside `vue.files`.
