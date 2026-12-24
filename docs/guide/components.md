# Components

Oxlint checks scripts in Vue and Svelte components, as well as frontmatter and supported
`<script>` blocks in Astro pages. The factory selects JavaScript or TypeScript rules for the
whole file, even when a component contains scripts in both languages.

## Vue

The factory enables Vue rules when the nearest `package.json` lists `vue` in `dependencies` or
`devDependencies`. Set `vue: true` to enable them explicitly or `vue: false` to disable them.

By default, `lumirelle/vue` applies to all `.vue` files. For components that use `<script setup>`,
the block enables `vue/no-import-compiler-macros` and treats the following script-setup macros
as read-only globals: `defineProps`, `defineEmits`, `defineExpose`, `defineOptions`, `defineSlots`,
`defineModel`, and `withDefaults`.

When TypeScript is enabled, the factory also enables `vue/define-emits-declaration`,
`vue/define-props-declaration`, and `vue/require-typed-ref`.

Use `vue.files` to limit Vue rules, macro globals, and Vue overrides to specific components.
Files outside that scope still receive the project's JavaScript or TypeScript rules. The same
applies to all `.vue` files if you set `vue: false`.

## Svelte and Astro

Oxlint extracts `<script>` blocks from Svelte components and frontmatter and supported
`<script>` blocks from Astro pages. You don't need to configure a separate parser.
The package has no `svelte` or `astro` option and adds no framework-specific rules for these files.
Don't rely on these checks to cover markup, template expressions, or styles.

## Physical Path Limits

Oxlint matches file patterns against the physical `.vue`, `.svelte`, or `.astro` file path.
The `lang` attribute doesn't change which rules the factory selects:

- When TypeScript is enabled, even a JavaScript `<script>` uses TypeScript rules. For example,
  Oxlint skips `no-undef` because TypeScript normally checks for undeclared names.
- When TypeScript is disabled, even a `<script lang="ts">` uses JavaScript rules.

If you know which components contain only JavaScript, you can restore `no-undef` for those files
without changing how Oxlint checks the rest of the project:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/linter-config'

export default oxlint(
  {},
  {
    files: ['components/Plain.vue'],
    rules: { 'no-undef': 'error' },
  },
)
```

The [Vue example](https://github.com/lumirelle/linter-config/blob/main/playground/vue/README.md)
uses this pattern for a directory of legacy components. See
[Scopes and File Replacement](./configuration.md#scopes-and-file-replacement) for the default
file patterns.
