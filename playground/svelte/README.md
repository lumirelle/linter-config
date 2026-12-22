# Svelte Stack Example

A Svelte component consumer of the public native Oxlint configuration. Oxlint natively extracts the component's `<script>` region and lints it with the project language baseline; there is no dedicated Svelte preset or manifest target.

## What It Demonstrates

[`src/Counter.svelte`](./src/Counter.svelte) is a clean component whose regular `<script>` region is extracted and checked. This example manifest omits a TypeScript dependency, so the extracted script receives the JavaScript baseline, including `no-undef` and `no-debugger`.

## Configuration

`oxlint.config.ts` imports the built Root entry and calls the factory without target options. The project baseline follows the nearest manifest: adding a direct `typescript` or `@typescript/native-preview` dependency switches the extracted script to the TypeScript baseline and retires `no-undef`, while an explicit `typescript: false` keeps the JavaScript baseline.

## Unsupported Regions and Limits

Oxlint checks only extracted `<script>` regions. Svelte markup, template expressions, styles, non-JS data and Svelte-specific rules are not promised. Component rules match the physical `.svelte` path rather than each embedded script's language: a JavaScript `<script>` in a typed project uses the TypeScript baseline, while a `lang="ts"` script in a JavaScript project uses the JavaScript baseline.

See [Native Oxlint Coordination](../../packages/config/src/native/README.md#vue-and-native-component-scripts) for the component scope contract and physical-path limits.

## Running

From the repository root after the package build:

```sh
mise run play:stacks svelte
```

The clean example lints with zero diagnostics. Intentional failures live in the shared [diagnostic fixture](../../test/fixtures/stacks/svelte/diagnostics).
