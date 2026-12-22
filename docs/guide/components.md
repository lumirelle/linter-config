# Components

Component support relies on Oxlint's native extraction of script blocks and frontmatter. It uses
physical component file paths rather than a separate configuration per embedded language, and it
does not add dedicated framework support beyond the reviewed Vue target.

## Vue

Direct `vue` dependencies activate the Vue target, and explicit `vue` booleans or option objects
override detection. `lumirelle/vue` applies the reviewed Vue rule selections, the JavaScript
script-setup rule `vue/no-import-compiler-macros`, and readonly script-setup macro globals
(`defineProps`, `defineEmits`, `defineExpose`, `defineOptions`, `defineSlots`, `defineModel`,
`withDefaults`) to the Vue scope.

When TypeScript is active, the same block layers `vue/define-emits-declaration`,
`vue/define-props-declaration` and `vue/require-typed-ref` over that JavaScript baseline. The typed
baseline `lumirelle/typescript/vue` applies the TypeScript baseline to every `.vue` file and retires
JavaScript-only baseline rules such as `no-undef`, independent of `vue.files`. An explicit
`typescript: true` forces the typed layer without a manifest dependency, and `typescript: false`
keeps only the JavaScript Vue baseline.

`vue.files` narrows every Vue-specific contribution: plugin rules, script-setup checks, typed Vue
setup checks, macro globals, and top-level and block overrides. Independent language baselines remain
active outside the Vue scope: in a TypeScript project, `.vue` files outside a narrowed scope keep the
typed baseline and retired JavaScript-only rules but lose Vue plugin rules, typed Vue setup checks
and macro globals; in a JavaScript project they keep the JavaScript baseline including `no-undef`.
With `vue: false`, every `.vue` file receives only the independent language baseline. For a known
JavaScript-only Vue path in a mixed TypeScript project, append a scoped override to restore
`no-undef`:

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint(
  {},
  {
    files: ['components/Plain.vue'],
    rules: { 'no-undef': 'error' },
  },
)
```

## Svelte and Astro

Svelte and Astro have no dedicated targets or block options. Oxlint natively extracts Svelte scripts
and Astro frontmatter plus eligible `<script>` blocks, and those physical files receive the
independent TypeScript baseline while TypeScript is active or the JavaScript baseline while it is
disabled.

Svelte markup and Astro templates, expressions, markup and styles are not promised coverage. Vue
rules do not apply to Svelte or Astro files.

## Physical Path Limits

Component rules match the physical file path rather than each embedded script's language:

- A JavaScript `<script>` in a typed project uses the typed baseline and loses `no-undef`.
- A `lang="ts"` script in a JavaScript project uses the JavaScript baseline and loses typed checks.
- The same limit applies to Vue `<script>` and `<script lang="ts">` regions in one component.

Use scoped overrides to restore rules for known JavaScript-only paths, or narrow the Vue block
scope when only some components should receive Vue-specific checks. See
[Scopes and File Replacement](./configuration.md#scopes-and-file-replacement) for replacement scope
semantics and [Type-Aware Linting](./type-aware.md#known-limits) for related limits.
