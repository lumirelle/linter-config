# Type-Aware Linting

> [!NOTE]
> If you use this package's `tsconfig` configs and enable Oxlint's type-aware linting, see
> [Content Mappers](#content-mappers) for the required external-code setting.

To catch mistakes that require type information, such as an unhandled promise, install
`tsrs` (recommended) or `oxlint-tsgolint` alongside Oxlint. Then enable `typeAware` in
your root config:

```ts
// oxlint.config.ts
import { oxlint } from '@lumirelle/code-style'

export default oxlint({
  typeAware: true,
  typeCheck: true, // Omit this if you run the TypeScript compiler separately.
})
```

## Root Options

- `typeAware: true` enables type-aware linting and tells the factory to select type-aware rules.
- `typeCheck: true` also asks Oxlint to report TypeScript compiler diagnostics. For example,
  assigning a string to a number can produce `typescript/TS2322` alongside lint findings such as
  `typescript/no-floating-promises`.

Set these options only in the root config. [Oxlint rejects either option in a nested config](https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect),
even if you set it to `false`. The factory includes only the options you specify. If you omit
both, it leaves out the `lumirelle/type-aware` block.

For a single run, use `oxlint --type-aware .` or `oxlint --type-aware --type-check .`. The factory can recognizes `--type-aware` as a separate argument before the first `--`, even if the config sets `typeAware: false`.

Oxlint rejects `--type-check` or `typeCheck: true` unless you also enable type-aware linting.

## Rule Selection

When you enable type-aware linting, the factory disables the syntax-only rules in the left
column so you don't get two reports for the same problem. The first two replacements apply
to both JavaScript and TypeScript. The rest apply only to TypeScript.

| Syntax-only rule                         | Type-aware rule                             |
| ---------------------------------------- | ------------------------------------------- |
| `no-throw-literal`                       | `typescript/only-throw-error`               |
| `prefer-promise-reject-errors`           | `typescript/prefer-promise-reject-errors`   |
| `no-implied-eval`                        | `typescript/no-implied-eval`                |
| `require-await`                          | `typescript/require-await`                  |
| `unicorn/no-unnecessary-await`           | `typescript/await-thenable`                 |
| `unicorn/prefer-string-starts-ends-with` | `typescript/prefer-string-starts-ends-with` |
| `unicorn/prefer-includes`                | `typescript/prefer-includes`                |

You may still see type-aware `typescript/*` rules in the resolved TypeScript config when
`typeAware` is off. Keeping those rules in the config lets you run them with `--type-aware`
without editing the file. Neither `typeCheck` nor `--type-check` changes which rules the
factory selects.

## Backend Selection

The version of `oxlint` this package used requires `tsrs` 7.1.0 or later, or `oxlint-tsgolint` 7.1.2000. If you install both, Oxlint prefers `tsrs-lint` (which is bundled with `tsrs` package). To try a specific backend, set `OXLINT_TSGOLINT_PATH` to its executable.

Oxlint needs a backend only for type-aware runs and reports an error if it can't find one.

Installing a backend or adding `tsconfig.json` doesn't enable TypeScript rules or type-aware
linting. See [Activation and Detection](./configuration.md#activation-and-detection) for how
the factory detects TypeScript.

If your project uses TypeScript project references, build the packages you depend on before
linting. Missing declaration files can cause `typescript/TS2307` and prevent the backend from
checking imported types.

Oxlint still checks the syntax of files outside your `tsconfig.json` include patterns.
The backend can use an inferred fallback program for some type-aware checks, but it may lack
the project's compiler options, ambient declarations, and type information needed to resolve
imports. See [Type-Aware Linting](https://oxc.rs/docs/guide/usage/linter/type-aware.html),
[tsgolint #1605](https://github.com/oxc-project/tsgolint/issues/1605), and
[tsgolint #1242](https://github.com/oxc-project/tsgolint/issues/1242).

### Content Mappers

If your `tsconfig.json` declares `contentMappers` (for example, the Vue config in this package
uses `@vue/content-mapper`), you should run `tsc` or `tsrs` with `--runExternalCode`.

Oxlint does not yet expose that flag for its type-aware backend, so you may need to set `TSRS_LINT_RUN_EXTERNAL_CODE=1` in the environment
until Oxlint supports `--run-external-code`. Without it, Oxlint reports `typescript(tsconfig-error): Content mappers require the '--runExternalCode' command line flag to be enabled.`

## Nested Configs and the Shared Registry

For nested configs, use this package in the root config and set `typeAware` on the factory.
Run Oxlint from the workspace root so it loads the root config first.

The factory records the root setting on `globalThis` in Oxlint's JavaScript runtime.
Nested configs read that setting to select rules. They don't copy the root options or
inherit the root package's dependencies.

Different copies of the package can share settings if they use a compatible registry protocol
and a shared JavaScript context. The factory uses a versioned `Symbol.for` key and identifies
each config by its normalized real path. It normalizes path separators and folds case on Windows.

When Oxlint reloads a config, the factory replaces the previous setting or removes it if you
omit `typeAware`. A nested config uses the nearest valid ancestor's setting. To detect edits,
deletions, and replacements, the factory checks the file's inode, size, and modification and
change times at nanosecond precision.

## Known Limits

If the factory can't read a root setting, nested configs use the syntax-only rules unless you
pass `--type-aware`. Check the following if your results differ between runs:

- **Native roots:** A root config that doesn't call `oxlint()` from this package doesn't record
  a setting. If you switch to a plain Oxlint config, the factory discards the previous record.
- **Evaluation order:** If Oxlint loads a child config first, the root setting isn't available yet.
  Running Oxlint from a child directory can skip the root config entirely.
- **Isolated contexts:** Workers and separate JavaScript runtimes can't read each other's settings.
- **Protocol mismatch:** Package copies that use different registry protocols can't share settings. The protocol version determines compatibility.
- **Wrappers:** A script can hide the calling config's location or drop CLI flags. Call the factory
  in the root config and [forward the flags](./usage.md#scripts-and-wrappers).
- **Editors and Composer:** The factory records the options you pass to `oxlint()`. Later Composer
  edits and editor settings don't update that record. Changes to an imported dependency alone
  may not invalidate it either.

For components that mix JavaScript and TypeScript, see
[Physical Path Limits](./components.md#physical-path-limits).
