# CLI and Editors

## Command Line

Run `oxlint .` from your project root. Oxlint uses the nearest config for each file. If a package
has its own config, Oxlint uses that config without merging in the parent config.

Choose the command that matches what you want to lint:

```sh
# Lint the workspace using each package's own config.
oxlint .

# Apply the root config to every file, ignoring nested configs.
oxlint -c oxlint.config.ts .

# Lint only the web package from its own directory.
cd packages/web && oxlint .
```

If you run Oxlint from a child directory, it may load only the child config. In that case, the
factory can't read the root config's `typeAware` setting. Run Oxlint from the workspace root to
share the setting, or pass `--type-aware` for a single run:

```sh
oxlint --type-aware .

# Include TypeScript compiler diagnostics in the same run.
oxlint --type-aware --type-check .
```

Pass `--type-aware` before the first `--`. Oxlint treats arguments after `--` as paths.
Both commands require a [type-aware backend](./type-aware.md#backend-selection).

## Editors

Oxlint's language server looks for a config relative to the file you're editing, even if your
editor starts the server outside the workspace.

To use the same type-aware rules in your editor and on the command line, set `typeAware` in
the root config and leave `oxc.typeAware` unset in VS Code. An editor setting can change how
Oxlint runs without changing which rules the factory selects for nested configs.

See [Editor and LSP Setup](./migration.md#editor-and-lsp-setup) for VS Code settings and
[Known Limits](./type-aware.md#known-limits) for details about config reloads.

## Scripts and Wrappers

Call `oxlint()` directly in `oxlint.config.ts` when possible. The factory looks for the config
file in the call stack. If a wrapper hides that file, the factory may look for `package.json`
relative to the wrapper instead. If you invoke Oxlint through a script, make sure the script
forwards `--type-aware`.

## Monorepo Workflows

Each config reads the nearest `package.json` independently. For example, one package can use
Jest and another can use Vitest without either package enabling both sets of rules.

If packages import types from each other's build output, build those packages before you run
type-aware linting. Otherwise, the backend may report missing declarations. See the
[monorepo example](https://github.com/lumirelle/linter-config/blob/main/playground/monorepo/README.md).

## Formatting Handoff

Set up the [Oxfmt factory](./configuration.md#formatting). Apply lint fixes before formatting so Oxfmt also formats the code that Oxlint changes:

```sh
oxlint --fix
oxfmt --write
```

In CI, run the checks without rewriting files:

```sh
oxlint --deny-warnings
oxfmt --check
```

For an example of how to configure Oxfmt, see the repository's
[`oxfmt.config.ts`](https://github.com/lumirelle/linter-config/blob/main/oxfmt.config.ts).
When contributing to this repository, run `mise run build` after checkout before using editor
formatting or Git hooks. Both repository configs import the built package.
