# Glossary

Lumirelle's shared native Oxlint configuration: one package that turns flat options into a reviewed
Oxlint configuration and composes it with consumer configuration.

## Language

**Root entry**:
The package's `.` specifier, which exports the default and named `oxlint` factory and the public
option and type declarations. The package ships no linter subpaths.
_Avoid_: index, main, subpath

**Factory**:
The `oxlint(options?, ...userConfigs)` function from the Root entry. It resolves the calling
configuration's project, builds named blocks and returns a thenable Composer.
_Avoid_: preset, generator, adapter

**Options**:
The flat `OxlintOptions` object passed to the factory. Top-level block keys toggle or configure
targets, while `ignores` and `overrides` customize the shared defaults.
_Avoid_: Source options, shared config

**Named block**:
One named native Oxlint configuration object emitted by the factory, such as `lumirelle/javascript`,
`lumirelle/typescript` or `lumirelle/vitest`. Composer operations address blocks by this stable
name.
_Avoid_: Module, Config object, section

**Target**:
A supported language, framework or runner selected by an option key and detected from the nearest
`package.json`: JavaScript, TypeScript, JSX accessibility, React, Next.js, Vue, Node, Jest and
Vitest. JavaScript is always active; other targets can be toggled explicitly.
_Avoid_: Domain, linter mode

**Composer**:
The thenable object returned by the factory. It resolves to the native Oxlint configuration and
supports named insertion, replacement, removal, override and rule editing.
_Avoid_: Emission, builder

**Detection**:
Resolving a target from direct dependencies in the nearest package manifest relative to the calling
configuration. Explicit options override detection; semantic activation never does.
_Avoid_: auto-activation, workspace crawl

**Inventory**:
The single reviewed rule selection in [`packages/config/src/native/rules.ts`](packages/config/src/native/rules.ts),
including conditional selections and their severities and options.
_Avoid_: generated table, rule map, coverage report

**Ignore list**:
The local default global ignores adapted from `@antfu/eslint-config` v9.5.1 `GLOB_EXCLUDE`. The
`ignores` option extends the list or replaces it with a callback result; Oxlint owns repository
`.gitignore` discovery.
_Avoid_: gitignore module, exclude globs

**Semantic linting**:
Type-aware Oxlint checking controlled by the root-only `typeAware` option, an exact `--type-aware`
CLI token before `--`, and a compatible backend such as `tsrs` or `oxlint-tsgolint`. `typeCheck`
adds compiler diagnostics without selecting semantic rules.
_Avoid_: backend detection, type-aware mode

**Root registry**:
The versioned `globalThis` registry keyed by normalized configuration location that shares the
explicit root `typeAware` setting with compatible nested factory calls in the same JavaScript
context.
_Avoid_: root import, root cache

**Stack**:
A kind of example project registered as a directory `playground/<stack>/` with a manifest and an
Oxlint configuration. The supported Stack names are `astro`, `javascript`, `monorepo`, `next`,
`node`, `react`, `svelte`, `typescript` and `vue`.
_Avoid_: template, scaffold

**Flavor**:
The linter dimension of a surviving legacy example directory under `playground/<flavor>/<stack>/`.
The current playground keeps the `oxlint` flavor until Stack examples replace the Flavor matrix.
_Avoid_: variant, mode
