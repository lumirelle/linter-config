# Glossary

Lumirelle's shared Oxlint and Oxfmt configurations give projects a common starting point for
linting and formatting.

## Language

**Root entry**:
The package's single public configuration entry point, which exposes both **Factories** and
their public types through named exports only.
_Avoid_: index, main, subpath

**Factory**:
An entry point for creating a tool configuration from shared defaults and project-specific options.
_Avoid_: preset, generator, adapter

**Oxlint factory**:
The `oxlint` **Factory** that detects project **Targets** and returns a **Composer** of **Named blocks**.

**Oxfmt factory**:
The `oxfmt` **Factory** that applies shared formatting defaults and returns a native Oxfmt configuration.

**TypeScript config**:
A shared `tsconfig.json` fragment exported as a package subpath and referenced through a project's
`extends` field. The package provides the `ts`, `vue` and `react` **TypeScript configs**.

**Oxlint options**:
The flat options that select **Targets** and customize the **Oxlint factory**'s shared defaults.
_Avoid_: Source options, shared config

**Oxfmt options**:
The native formatting and file selection settings a project supplies to the **Oxfmt factory**,
with additional support for an **Ignore list** callback.

**Named block**:
One named native Oxlint configuration object emitted by the **Oxlint factory**, such as `lumirelle/javascript`,
`lumirelle/typescript` or `lumirelle/vitest`. Composer operations address blocks by this stable
name.
_Avoid_: Module, Config object, section

**Target**:
A supported language, framework or runner selected by an option key and detected from the nearest
`package.json`: JavaScript, TypeScript, JSX accessibility, React, Next.js, Vue, Node, Jest and
Vitest. JavaScript is always active; other targets can be toggled explicitly.
_Avoid_: Domain, linter mode

**Composer**:
The thenable object returned by the **Oxlint factory**. It resolves to the native Oxlint configuration and
supports named insertion, replacement, removal, override and rule editing.
_Avoid_: Emission, builder

**Detection**:
Resolving a target from direct dependencies in the nearest package manifest relative to the calling
configuration. Explicit options override detection; semantic activation never does.
_Avoid_: auto-activation, workspace crawl

**Inventory**:
The reviewed Oxlint rule selection, including conditional rules, severities and options.
_Avoid_: generated table, rule map, coverage report

**Ignore list**:
The default file exclusions shared by the **Oxlint factory** and **Oxfmt factory**.
In both tools, an array extends the list and a callback replaces it with its return value.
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
