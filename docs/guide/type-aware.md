# Type-Aware Linting

Type-aware linting is opt-in and independent of installation, target detection and compiler
diagnostics. Oxlint owns type-aware backend discovery, validation and TypeScript project resolution;
this package supplies the reviewed semantic rule selections and coordinates root settings with
nested configurations.

## Root Options

`typeAware` and `typeCheck` are optional booleans and are **root config only**. Oxlint reports an
error if either is set in a nested config, even when set to `false`. Emitted options contain only
explicitly supplied values, including `false`; when both are omitted, the factory emits no
`lumirelle/type-aware` block.

- `typeAware` controls whether conditional semantic replacements are selected. It is also recorded
  in the shared root registry for nested configurations.
- `typeCheck` adds TypeScript compiler diagnostics and requires type-aware linting to be enabled. It
  does not select conditional semantic rules and does not participate in rule-selection lookup.

Neither `tsrs` nor `oxlint-tsgolint` installation, nor a `tsconfig.json`, activates TypeScript or
semantic linting. Only `typeAware` and an exact `--type-aware` CLI token before `--` select
conditional semantic rules; `--type-check` and `typeCheck` never select them.

An exact `--type-aware` token before the first `--` in `process.argv.slice(2)` activates semantic
replacements for one CLI run without changing the emitted default value. Saved semantic
`typescript/*` declarations remain in the emitted configuration even while selection is off, so a
one-off `--type-aware` run can activate them. Arguments after `--` are not read as flags.

```ts
// oxlint.config.ts
import oxlint from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
  typeCheck: true, // Only when compiler diagnostics are wanted.
})
```

See the [Oxlint nested configuration reference](https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect)
for the root-only option rules.

## Rule Selection

Semantic selection swaps syntax-only checks for type-aware equivalents without changing the single
reviewed inventory. Conditional replacements follow the resolved root `typeAware` setting (or an
exact `--type-aware` token before `--`), never `typeCheck` or `--type-check`.

- **JavaScript:** when selection is off, `no-throw-literal` and `prefer-promise-reject-errors` stay
  enabled. When selection is on, those turn off and `typescript/only-throw-error` and
  `typescript/prefer-promise-reject-errors` take their place. This applies to JavaScript and JSX
  files, and to typed files when TypeScript is disabled.
- **TypeScript:** when selection is off, these seven fallbacks stay enabled:
  `no-implied-eval`, `no-throw-literal`, `prefer-promise-reject-errors`, `require-await`,
  `unicorn/no-unnecessary-await`, `unicorn/prefer-string-starts-ends-with` and
  `unicorn/prefer-includes`. When selection is on, they turn off and their semantic declarations
  stay enabled: `typescript/no-implied-eval`, `typescript/only-throw-error`,
  `typescript/prefer-promise-reject-errors`, `typescript/require-await`,
  `typescript/await-thenable`, `typescript/prefer-string-starts-ends-with` and
  `typescript/prefer-includes`.

Each mutually exclusive throw or rejection sample therefore reports the intended fallback when
selection is off and one semantic diagnostic when it is on, provided the installed backend runs.

`typeCheck` adds TypeScript compiler diagnostics such as `typescript/TS2322` alongside rule
diagnostics like `typescript/no-floating-promises`. An assignment mismatch is a compiler diagnostic,
not a floating-promise replacement. Type-checking requires type-aware linting: `typeCheck: true` or
`--type-check` without type-aware activation makes Oxlint exit with its requirement message while
the emitted conditional rules remain on the non-semantic fallback.

## Backend Selection

Oxlint selects, installs, prioritizes and resolves the type-aware backend and TypeScript projects.
The factory never detects, selects or filters rules by backend.

- Install `tsrs` (recommended, 7.1.0 or newer) or `oxlint-tsgolint` (7.1.2000 is compatible with this
  inventory) alongside `oxlint` in the project.
- When both are available, Oxlint prefers `tsrs-lint`. Set `OXLINT_TSGOLINT_PATH` to override backend
  selection for isolated runs.
- When type-aware linting is enabled and no backend is found, Oxlint fails with its missing
  type-aware linter message. Runs with type-aware selection off do not require a backend.

Project references are resolved per `tsconfig` by the backend. Build dependency packages so their
declaration files exist before semantic runs; missing declaration output can leave imported types
unresolved and produce compiler errors such as `typescript/TS2307` instead of the expected semantic
rule. Files outside a `tsconfig` include remain lint inputs: Oxlint still applies syntax rules to
them and can provide simple semantic diagnostics through its fallback program, while
declaration-dependent behavior remains a backend and project configuration concern.

## Nested Configs and the Shared Registry

For nested configs, use this package in the root config and set `typeAware` on the factory. The
factory records this setting on `globalThis` in Oxlint's JavaScript runtime. Nested configs use that
record to select rules, not to enable semantic linting. This requires a compatible registry protocol
and a shared JavaScript context.

The root config must evaluate first. The registry uses a versioned shared `Symbol.for` protocol and
is keyed by normalized configuration location (real path, platform case folding and forward slashes),
so compatible package copies share state even across package versions. Each evaluation overwrites
explicit values and evicts omitted ones. Ancestor lookup validates cached candidates against inode,
size, nanosecond modification time and nanosecond change time, discarding missing or revised config
files. There are no timers, watchers, root imports or working-directory inference.

The record selects rules only; nested configs never emit inherited root options. Local target
detection remains local to each calling configuration. Nested configs must not set either root-only
option, even to `false`, or Oxlint rejects the configuration.

See the [Oxlint nested configuration reference](https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect).

## Known Limits

- **Native roots:** A root config that bypasses this factory does not write a registry record.
  Replacing a factory root with a native config invalidates the old file revision, so nested
  selection falls back to its default rather than reading the native root's options.
- **Evaluation order:** The root config must evaluate before nested configs. If a nested config is
  evaluated first, or the root did not evaluate in the same context, conditional replacements use
  the nested default or the CLI token.
- **Independent child invocation:** Running Oxlint from a child directory may load only the child
  config in a fresh process; the root record is then absent until the root evaluates in that
  process.
- **Isolated contexts:** A compatible registry protocol and a shared JavaScript context are
  required. Isolated contexts, workers or separate runtimes cannot see another context's record,
  and cache refresh cannot span them.
- **Protocol mismatch:** Package copies using a different registry protocol version do not share
  state; each protocol has its own registry. Package version numbers do not enforce compatibility.
- **Wrappers:** A helper module that calls the factory is not a configuration file. The factory
  prefers the calling config frame when available, but wrappers may not forward CLI arguments or
  preserve the original config location; pass the setting in the root config itself.
- **Editor and Composer changes:** Editor language servers that launch outside the workspace still
  resolve a config from the edited document, but reloads depend on Oxlint re-evaluating the config
  in a shared context. The registry records factory evaluation input; later Composer edits or
  editor-side option changes do not rewrite a root record or emit inherited options.
- **Metadata validation:** File revision metadata catches config replacement, deletion and
  recreation, but cannot observe arbitrary dependency changes or editor overrides.
- **Backend and project references:** The factory does not install or resolve a type-aware backend,
  crawl workspaces or manage project references. Install compatible `tsrs` or `oxlint-tsgolint`
  separately and let Oxlint and the backend handle project resolution.
- **Physical component paths:** Native overrides match the physical `.vue`, `.svelte` or `.astro`
  file path, not individual embedded script languages. See [Components](./components.md#physical-path-limits).
