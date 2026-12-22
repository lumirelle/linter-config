# Vue Stack Example

A Vue single-page consumer of the public native Oxlint configuration. The manifest declares `vue`, `typescript` and `vitest`, so the factory detects the Vue, TypeScript and Vitest blocks without explicit options.

## What It Demonstrates

- JavaScript and TypeScript Vue scripts in the same mixed project.
- Script-setup macro globals (`defineProps`, `defineEmits`, `defineExpose`, `defineOptions` and the other documented compiler macros) with typed Vue checks.
- Scoped restoration of `no-undef` for the known JavaScript-only `src/legacy/**/*.vue` path in a mixed TypeScript project.
- Narrowing Vue-specific rules to `src/App.vue`, `src/components/**/*.vue` and `src/legacy/**/*.vue` while the language baselines keep linting `src/admin/PlainPanel.vue` outside that scope.
- A clean Vitest suite in `src/counter.test.ts` that activates the detected Vitest runner rules.

## Layout

- [`src/App.vue`](./src/App.vue) uses `<script setup lang="ts">` inside the narrowed Vue scope.
- [`src/components/GreetingCard.vue`](./src/components/GreetingCard.vue) uses typed props, typed emits, a typed ref and script-setup macros.
- [`src/legacy/LegacyCounter.vue`](./src/legacy/LegacyCounter.vue) is a JavaScript script-setup component whose known path receives the restored `no-undef` check while its Vue macros stay recognized.
- [`src/admin/PlainPanel.vue`](./src/admin/PlainPanel.vue) sits outside the narrowed Vue scope and still receives the independent TypeScript language baseline with retired JavaScript-only rules.
- [`src/counter.ts`](./src/counter.ts) and [`src/counter.test.ts`](./src/counter.test.ts) form the clean Vitest suite.

## Configuration

`oxlint.config.ts` imports the built Root entry and passes a Vue option object with replacement `files`, plus an appended scoped configuration that restores `no-undef` for `src/legacy/**/*.vue`.

Vue contributions follow the physical `.vue` path, not an individual script's language. A mixed TypeScript project retires JavaScript-only checks such as `no-undef` for every component path, including a JavaScript `<script>`. Restore `no-undef` with a scoped override for known JavaScript-only component paths, and narrow `vue.files` when only some components should receive Vue plugin rules, macro globals and typed Vue setup checks. Independent language baselines remain active outside the narrowed Vue scope.

## Unsupported Regions and Limits

The shared configuration adds no standalone template analysis, markup, style, non-JS data or dedicated Vue block beyond Oxlint's native Vue support. Script-setup macro globals and Vue plugin rules apply only where the Vue scope matches; a `.vue` file outside that scope keeps its language baseline but loses Vue macros and Vue-specific diagnostics. Template expressions and styles are not promised to receive the same checks as script regions.

See [Native Oxlint Coordination](../../packages/config/src/native/README.md#vue-and-native-component-scripts) for the component scope contract and physical-path limits.

## Running

From the repository root after the package build:

```sh
mise run play:stacks vue
```

The clean example lints with zero diagnostics. Intentional failures live in the shared [diagnostic fixture](../../test/fixtures/stacks/vue/diagnostics). Run the Vitest suite from this directory with `nub run test`.
