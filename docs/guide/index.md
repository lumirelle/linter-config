# Guide

`@lumirelle/linter-config` is Lumirelle's opinionated Oxlint configuration, designed for use with
Oxfmt. Oxlint checks the code, and Oxfmt owns formatting, so lint fixes and formatter output converge
instead of fighting each other.

An optional ESLint extension may be considered after this major release for concrete coverage gaps.
It is neither shipped nor required for this version.

> [!CAUTION]
> This major version is still in alpha testing. Its API and default rules may change.

## Quick Start

Install the package and its required Oxlint peer:

```sh
nub add -D @lumirelle/linter-config oxlint
# Or PNPM
pnpm add -D @lumirelle/linter-config oxlint
# Or NPM
npm install -D @lumirelle/linter-config oxlint
```

Add `tsrs` (recommended) or `oxlint-tsgolint` when you want type-aware semantic linting. Backend
installation never activates semantic linting by itself.

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint()
```

The factory detects your project from the nearest package manifest relative to the configuration
file, emits a reviewed native Oxlint baseline and returns a thenable Composer you can customize.

## Guide Pages

- [Configuration](./configuration.md): installation, activation and detection, explicit toggles,
  replacement file scopes, ignores, override precedence, named blocks and composition.
- [Type-Aware Linting](./type-aware.md): root-only options, semantic rule selection, backend choice,
  nested configuration coordination, the shared registry and known limits.
- [Components](./components.md): Vue rules and script-setup behavior, Svelte and Astro extraction,
  and physical-path limits.
- [CLI and Editor Usage](./usage.md): root and child invocation, explicit configuration, editors,
  wrappers and the Oxlint/Oxfmt formatting handoff.
- [Direct Migration Guide](./migration.md): dependency removal and installation, Root entry imports,
  option and rule ID mapping, overrides, ignores, type-aware backends, workspaces, editors, known
  limits and Oxfmt pairing for existing consumers.

Repository-wide terms are defined in the [glossary][glossary], and the
[package README][readme] mirrors the repository root. Runnable examples live in the
[playground][playground].

## Alpha Contract

This major version is still in alpha testing. The single native Root entry, public options, named
blocks and reviewed default rules may change before the next stable release. Check the
[package README][readme] for the current installation contract and the
[configuration guide](./configuration.md) for the detailed behavior.

[glossary]: https://github.com/lumirelle/linter-config/blob/main/GLOSSARY.md
[playground]: https://github.com/lumirelle/linter-config/blob/main/playground/README.md
[readme]: https://github.com/lumirelle/linter-config#readme
