# Native Oxlint Coordination

The native factory coordinates type-aware rule selection between root and nested Oxlint configs. Both options are emitted only when explicitly supplied, including `false`. Oxlint owns discovery, validation and backend resolution. The single approved rule inventory lives in `src/native/rules.ts`; target modules re-export their reviewed slices from it.

## Framework Rule Inventory

`lumirelle/jsx-a11y`, `lumirelle/react` and `lumirelle/nextjs` apply the exact reviewed selections from the approved native rule draft (`rules['jsx-a11y']`, `rules.react` including React performance, `rules.nextjs`, and `conditions.react.nextjsRouteFiles`). Accessibility follows active React or Vue unless `jsx`, `jsx.a11y` or `jsx: false` overrides it. Global and module overrides, including the `jsx` alias, layer over the full inventory with module overrides winning.

## File Scopes, Ignores, and Overrides

`files` replaces the default scope for every contribution of `jsx.a11y`, `react`, `nextjs`, `vue`, `jest` and `vitest`, including rules, Vue setup globals, conditional rules and exceptions. Language baselines remain outside the Vue module scope. The Next.js route export exception applies only at the intersection of active React, Next.js and `**/app/**/{page,layout,route}.{jsx,tsx}` paths, including custom React and Next.js scopes. `max-nested-callbacks` is disabled on conventional tests and on the union of active runner scopes; each runner replaces only its own scope.

`ignores` extends a local default list adapted from `@antfu/eslint-config` v9.5.1 `GLOB_EXCLUDE`. A callback receives a fresh copy of those defaults and returns the replacement list. Repository `.gitignore` filtering stays with Oxlint's native discovery.

Rule precedence runs from built-in defaults and conditions through top-level `overrides[block]`, module-level `<block>.overrides` and `typescript.overridesTypeAware`, then appended user configs and Composer operations. Both override forms address every block, the `jsx` override key aliases `lumirelle/jsx-a11y`, and disabled targets stay disabled.

## Jest and Vitest Runner Rules

Direct `jest` and `vitest` dependencies in the nearest manifest activate the corresponding runner blocks. Explicit booleans override detection, and an option object enables the runner with its custom scope and overrides. Conventional tests keep both active runners on their default scopes, so both reviewed inventories overlap there until the suites are split. A runner's `files` option replaces only that runner's scope for its complete rule set and overrides.

`lumirelle/jest` and `lumirelle/vitest` carry the exact `rules.jest` and `rules.vitest` selections from `src/native/rules.ts`, preserving every severity and option, including the warning-level `vitest/warn-todo`. Top-level `overrides.jest` or `overrides.vitest` apply before module-level overrides, and both stay inside the runner's resolved scope. Disabled runners emit neither rules nor scoped overrides.

`conditions.tests.rules` turns `max-nested-callbacks` off after the language baselines on conventional tests regardless of runner activation and on the union of every active runner scope, including explicit replacement globs. The runner rule blocks themselves keep their own replacement scopes, so Jest rules never leak into a Vitest-only scope and vice versa. Conventional tests retain the exception even when both runners are disabled or split, while ordinary files and unconventional files outside every active runner scope keep the baseline `max-nested-callbacks` selection.

## JavaScript and Node Baselines

The `lumirelle/javascript` baseline applies the approved `eslint`, `oxc`, `unicorn`, `import`, `promise` and `jsdoc` selections to JavaScript and JSX files, Vue files, and typed files when TypeScript is disabled, including scripts and tests. Its conditional `typeAware` fallback changes with the resolved type-aware mode; semantic replacements stay selected for explicit `--type-aware` runs. JavaScript cannot be disabled.

Module kind comes from explicit extensions plus the owning manifest: `.mjs` is always ESM and `.cjs` is always CommonJS. Ambiguous `.js` and `.jsx` files are CommonJS only when `package.json` declares `"type": "commonjs"`; otherwise they use the ESM selection. `lumirelle/javascript/esm` adds the ESM-only condition and `lumirelle/node/commonjs` adds the CommonJS-only Node rules to those scopes.

The `lumirelle/node` block applies the approved Node selections by default and can be disabled with `node: false`. Browser and Node globals always stay active from the base environment even when Node rules are disabled. The Node switch controls rules only, not language globals.

## TypeScript Baseline and Module Semantics

TypeScript activates from a direct `typescript` or `@typescript/native-preview` dependency in the nearest manifest, or explicitly through `options.typescript` with a boolean or option object. Backends such as `tsrs` or `oxlint-tsgolint` and `tsconfig` files do not activate it. An explicit `typescript: false` disables the typed baseline and keeps the JavaScript fallback on TypeScript and component files.

The baseline uses the 410 approved selections from the native rule draft, including semantic `typescript/*` declarations kept for CLI `--type-aware` activation. Its unconditional scope covers `**/*.{ts,tsx,mts,cts,svelte,astro}`, plus `**/*.vue` when Vue is inactive; declarations, tests and config scripts follow the same extension scopes. When Vue is active, `lumirelle/typescript/vue` layers typed checks on the Vue replacement scope and retires JavaScript-only rules; Vue setup rules and macro globals stay in the Vue block. The JavaScript scope excludes typed files while TypeScript is active and expands to them when it is disabled. Both language baselines keep independent overrides: JavaScript overrides do not propagate to TypeScript files and vice versa.

The TypeScript conditional selections apply `conditions.typescript.esmOnly` after the unconditional rules. In a manifest with `"type": "commonjs"`, only `**/*.mts` receives `unicorn/prefer-module` and `typescript/no-require-imports`; otherwise `**/*.{ts,tsx,mts}` receives them, so ambiguous `.ts` files follow the manifest type and `.cts` stays CommonJS. When type-aware mode is off, the seven nonsemantic fallbacks from `conditions.typescript.typeAware.off` stay enabled; when on, they are turned off while the semantic declarations remain. `typescript.overridesTypeAware` sits after top-level and module TypeScript overrides and before appended user configs and Composer edits.

## Conditional Replacements

Semantic selection swaps syntax-only checks for type-aware equivalents without changing the single
approved rule inventory in `src/native/rules.ts`. The JavaScript condition keeps
`no-throw-literal` and `prefer-promise-reject-errors` enabled when type-aware selection is off. When
it is on, those two rules turn off and `typescript/only-throw-error` and
`typescript/prefer-promise-reject-errors` take their place. The same choice applies to JavaScript
and JSX files and to typed files when TypeScript is disabled.

The TypeScript condition keeps seven nonsemantic fallbacks when type-aware selection is off:
`no-implied-eval`, `no-throw-literal`, `prefer-promise-reject-errors`, `require-await`,
`unicorn/no-unnecessary-await`, `unicorn/prefer-string-starts-ends-with` and
`unicorn/prefer-includes`. When selection is on, those fallbacks turn off while the matching
semantic declarations already present in the TypeScript inventory stay enabled:
`typescript/no-implied-eval`, `typescript/only-throw-error`,
`typescript/prefer-promise-reject-errors`, `typescript/require-await`,
`typescript/await-thenable`, `typescript/prefer-string-starts-ends-with` and
`typescript/prefer-includes`.

Selection follows the resolved root `typeAware` setting, overridden by an exact `--type-aware`
token before `--`, but never by `typeCheck` or `--type-check`. Emitted options keep the explicit
configuration value. Each mutually exclusive JavaScript or TypeScript throw or rejection sample
therefore produces the intended fallback diagnostic when selection is off and one semantic
diagnostic when it is on, provided the installed backend runs. Semantic declarations remain in the
emitted configuration even while type-aware selection is off so a one-off `--type-aware` CLI run
can activate them.

## Semantic Backends and Compiler Diagnostics

Oxlint owns type-aware backend discovery, precedence and TypeScript project resolution. The factory
never detects, selects or filters rules by backend. Install either `tsrs` (recommended, 7.1.0 or
newer) or `oxlint-tsgolint` (7.1.2000 is compatible with this inventory) alongside `oxlint` in the
project. When both are available, Oxlint prefers `tsrs-lint`; the `OXLINT_TSGOLINT_PATH`
environment variable overrides backend selection for isolated runs. When type-aware linting is
enabled and no backend can be found, Oxlint fails with its missing type-aware linter message; runs
with type-aware selection off do not require a backend.

`typeCheck` adds TypeScript compiler diagnostics such as `typescript/TS2322` to rule diagnostics
like `typescript/no-floating-promises`. An assignment mismatch is a compiler diagnostic, not a
floating-promise rule replacement. Type-checking requires type-aware linting: `typeCheck: true` or
`--type-check` without type-aware activation makes Oxlint exit with its requirement message while
the emitted conditional rules remain on the nonsemantic fallback.

Project references are resolved per tsconfig by the backend. Build dependency packages so their
declaration files exist before semantic runs; missing declaration output can leave imported types
unresolved and produce compiler errors such as `typescript/TS2307` instead of the expected semantic
rule. Files outside a tsconfig include remain lint inputs: Oxlint 1.98 still applies syntax rules to
them and can provide simple semantic diagnostics through its fallback program, while
declaration-dependent behavior remains a backend and project configuration concern.

## Vue and Native Component Scripts

`lumirelle/vue` applies the approved `rules.vue` selections, the JavaScript script-setup rule (`vue/no-import-compiler-macros`) and readonly script-setup macro globals (`defineProps`, `defineEmits`, `defineExpose`, `defineOptions`, `defineSlots`, `defineModel`, `withDefaults`) to the Vue replacement scope. When TypeScript is active, the same block layers `vue/define-emits-declaration`, `vue/define-props-declaration` and `vue/require-typed-ref` over that JavaScript baseline. An explicit `typescript: true` forces the typed layer without a manifest dependency, and `typescript: false` keeps only the JavaScript Vue checks.

Regular `rules.vue` checks run on both JavaScript and typed Vue scripts, while the TypeScript Vue overlay retires JavaScript-only baseline rules such as `no-undef`. `vue.files` narrows every Vue contribution: plugin rules, script-setup checks, macro globals, top-level and module overrides, and the typed Vue overlay. Independent language baselines stay active outside the Vue scope, so `.vue` files outside a narrowed scope keep the JavaScript baseline (including `no-undef`) without Vue plugin rules or macro globals. For a known JavaScript-only Vue path in a mixed TypeScript project, append a scoped override to restore `no-undef`:

```ts
export default oxlint(
  {},
  {
    files: ['components/Plain.vue'],
    rules: { 'no-undef': 'error' },
  },
)
```

Svelte and Astro have no dedicated presets or module options. Oxlint natively extracts Svelte scripts and Astro frontmatter plus eligible `<script>` blocks, and those physical files receive the independent TypeScript baseline while TypeScript is active or the JavaScript baseline while it is disabled. Svelte markup and Astro templates, expressions, markup and styles are not promised. Component rules match the physical file path rather than each embedded script's language: a JavaScript `<script>` in a typed project uses the typed baseline and loses `no-undef`, while a `lang="ts"` script in a JavaScript project uses the JavaScript baseline and loses typed checks. The same physical-path limit applies to Vue `<script>` and `<script lang="ts">` regions in one component; scoped overrides can restore rules for known JavaScript-only paths.

## Shared Registry and Evaluation Order

For nested configs, use this package in the root config and set `typeAware` on the factory. The factory records this setting on `globalThis` in Oxlint's JavaScript runtime. Nested configs use that record to select rules, not to enable semantic linting. This requires a compatible registry protocol and a shared JavaScript context.

The root config must evaluate first. The registry is keyed by the normalized calling config location (real path, platform case and forward slashes) under a shared `Symbol.for` protocol, so compatible package copies share state. Evaluation overwrites explicit `typeAware` values and evicts omitted ones. Ancestor lookup validates cached candidates against inode, size, nanosecond modification time and nanosecond change time, discarding missing or revised config files. There are no timers, watchers, root imports or working-directory inference.

Selection uses the resolved root `typeAware` setting or an exact `--type-aware` token in `process.argv.slice(2)` before the first `--`. It never changes the emitted default and never selects from `typeCheck` or `--type-check`. Local target detection remains local, and nested configs never emit inherited root options. A nested config that sets either root-only option is rejected by Oxlint, even when the value is `false`.

See the [Oxlint nested configuration reference](https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect).

## Repository Rehearsal and Formatter Gate

The root `oxlint.config.native.ts` rehearses the repository's future native configuration against the built `dist/native.mjs` staging entry without changing the public exports or removing the legacy configuration. It enables explicit root `typeAware` and `typeCheck` and keeps the legacy fixture and playground ignores, including the future `playground/*/src/**` Stack layout. The native repository test resolves that configuration for representative repository JS, TS, test, documentation and configuration files and compares effective enabled rules, severities and options with the approved inventory, including a check that no rule outside the inventory or conditions is enabled.

`mise run rehearsal` builds first and runs real Oxlint over the repository, every existing Oxlint consumer example in a scratch copy using the staged factory, every registered Stack example and the formatter gate. `mise run play:stacks` lints registered Stack examples directly. The Stack catalog in `playground/stacks.ts` discovers `playground/<stack>/package.json` directories independently of the legacy `<flavor>/<stack>` layout and exposes the nine supported Stack names; `playground/stack-harness.ts` lints a Stack from its own directory with real Oxlint and `--deny-warnings`, so example groups can register their own directories and tests without editing the harness. Existing legacy examples and tests stay operational until replaced.

The formatter gate in `scripts/formatter-gate.ts` creates a scratch consumer project with cleanable JS, TS and Vue fixtures containing a hex literal and a Vue template. It runs `oxlint --fix`, `oxfmt --write`, `oxlint --deny-warnings` and `oxfmt --check`, then repeats both writes and compares fixture bytes after each tool with the first formatted result so a formatter rewrite cannot hide an earlier lint rewrite. `mise run formatter-gate` runs the gate, the Vitest suite runs it in everyday CI, the `hk` check hook runs the task on selected files, and `mise run prerelease` includes the task before release. The legacy `oxlint` and `eslint` hook steps remain until the atomic cutover switches them to the native configuration.

## Known Limits

- **Shared context:** A compatible registry protocol and a shared JavaScript context are required. Isolated contexts, workers or separate runtimes cannot see another context's record, and cache refresh cannot bridge them.
- **Evaluation order:** The root config must evaluate before nested configs. If a nested config is evaluated first, or the root did not evaluate in the same context, conditional replacements use the nested default or the CLI token.
- **Independent child invocation:** Running Oxlint from a child directory may load only the child config in a fresh process; the root record is then absent until the root evaluates in that process.
- **Native roots:** A root config that bypasses this factory does not write a registry record. Changing a factory root into a native config invalidates the old revision, so nested selection falls back to its default rather than reading the native root's options.
- **Protocol mismatch:** Package copies using a different registry protocol version do not share state; each protocol has its own registry.
- **Wrappers:** A helper module that calls the factory is not a configuration file. The factory prefers the calling config frame when available, but wrappers may not forward CLI arguments or preserve the original config location; pass the setting in the root config itself.
- **Editor and Composer changes:** Editor language servers that launch outside the workspace still resolve a config from the edited document, but reloads depend on Oxlint re-evaluating the config in a shared context. The registry records factory evaluation input; later Composer edits or editor-side option changes do not rewrite a root record or emit inherited options. Metadata validation also cannot observe arbitrary dependency changes, only the config file's revision.
- **Backend and project references:** The factory does not install or resolve a type-aware backend, crawl workspaces or manage project references. Backend discovery and precedence, missing backend failures, compiler diagnostics, declaration build prerequisites, project references, unmatched files and backend rule coverage remain Oxlint and backend concerns. Install compatible `tsrs` (recommended) or `oxlint-tsgolint` separately.
- **Physical component paths:** Native overrides match the physical `.vue`, `.svelte` or `.astro` path, not individual script languages. A typed project applies the typed baseline and retires JavaScript-only checks across the component, even on a JavaScript `<script>`; a JavaScript project applies JavaScript checks to `lang="ts"` scripts. Use a scoped override for known JavaScript-only component paths, or narrow the Vue module scope when only some components should receive Vue-specific checks.
