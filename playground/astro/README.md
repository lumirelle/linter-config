# Astro Stack Example

An Astro page consumer of the public native Oxlint configuration. Oxlint natively extracts Astro frontmatter and eligible `<script>` regions and lints them with the project language baseline; there is no dedicated Astro preset or manifest target.

## What It Demonstrates

[`src/pages/index.astro`](./src/pages/index.astro) is a clean page with both a frontmatter block and an eligible `<script>` block. This example manifest omits a TypeScript dependency, so both extracted regions receive the JavaScript baseline, including `no-undef` and `no-debugger`.

## Configuration

`oxlint.config.ts` imports the built Root entry and calls the factory without target options. The project baseline follows the nearest manifest: adding a direct `typescript` or `@typescript/native-preview` dependency switches extracted regions to the TypeScript baseline and retires `no-undef`, while an explicit `typescript: false` keeps the JavaScript baseline.

## Unsupported Regions and Limits

Only frontmatter and eligible `<script>` regions recognized natively by Oxlint are checked. Astro templates, template expressions, markup, styles, non-JS data and Astro-specific rules are not promised. Extracted regions match the physical `.astro` path rather than each embedded region's language: JavaScript frontmatter or scripts in a typed project use the TypeScript baseline, while TypeScript regions in a JavaScript project use the JavaScript baseline.

See [Native Oxlint Coordination](../../packages/config/src/native/README.md#vue-and-native-component-scripts) for the component scope contract and physical-path limits.

## Running

From the repository root after the package build:

```sh
mise run play:stacks astro
```

The clean example lints with zero diagnostics. Intentional failures live in the shared [diagnostic fixture](../../test/fixtures/stacks/astro/diagnostics).
