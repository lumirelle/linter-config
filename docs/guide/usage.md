# CLI and Editor Usage

This page covers how Oxlint discovers configurations, how root and child invocations behave, how
editors interact with the shared registry, and how linting hands off to Oxfmt.

## Command Line

Run Oxlint normally; it discovers the nearest configuration for the files it lints:

```sh
oxlint .
```

Nested configuration discovery belongs to Oxlint. A workspace with a root `oxlint.config.ts` and a
child configuration does not implicitly merge their contents; each configuration's factory detects
its own nearest package manifest. Use a root invocation when semantic root coordination is expected,
or an explicit configuration when you need a specific config for every file.

```sh
# From a workspace root: root and nested configs can evaluate together.
oxlint .

# From a child directory: may load only the child config in a fresh process.
cd packages/web && oxlint .

# Explicit configuration: disables nested discovery.
oxlint -c oxlint.config.ts .
```

Running from a child directory may leave the root registry record absent because the root config did
not evaluate in that process. A one-off CLI flag can still select semantic replacements:

```sh
# Exact token before `--`: selects semantic replacements without changing emitted defaults.
oxlint --type-aware .

# After `--`, the token is a path/argument, not an Oxlint flag.
oxlint . -- --type-aware

# Compiler diagnostics require type-aware linting to be enabled.
oxlint --type-check --type-aware .
```

`typeAware` and `typeCheck` are root-only in configuration files. Set them only in the root config
that imports this package; Oxlint rejects either option in a nested configuration even when set to
`false`. For `--type-check` and backend details, see [Type-Aware Linting](./type-aware.md).

## Editors

Oxlint's language server resolves a configuration from the edited document, including when the
server launches outside the workspace. Reloads re-evaluate configuration files; the shared registry
validates cached ancestor files by inode, size and nanosecond modification and change times, and
reloads through `true`, `false`, omitted settings, config replacement, deletion and recreation.

Editor coordination still needs the root and child configs to use this package, the root config to
evaluate first, and a shared JavaScript context with a compatible registry protocol. Later Composer
edits or editor-side option changes do not rewrite a root registry record or emit inherited options.
See [Nested Configs and the Shared Registry](./type-aware.md#nested-configs-and-the-shared-registry)
and [Known Limits](./type-aware.md#known-limits).

## Scripts and Wrappers

A helper module that calls the factory is not a configuration file. The factory prefers the calling
configuration frame when one is available, but wrappers may not forward CLI arguments or preserve
the original configuration location. Pass root options in the root configuration file itself.

## Monorepo Workflows

Each package configuration detects its own nearest manifest independently; the factory never crawls
workspaces or derives project identity from the working directory. Use Oxlint's nested discovery for
root and child runs, or an explicit `-c` configuration when you want one config to cover files from
another directory.

For type-aware runs, build dependency packages so their declaration files exist before semantic
linting. Project references and unmatched-file handling remain backend concerns; see
[Backend Selection](./type-aware.md#backend-selection).

## Formatting Handoff

Oxlint checks code, and Oxfmt owns formatting, so the two tools converge instead of fighting each
other. The repository's formatter gate runs the handoff on cleanable fixtures in this order:

```sh
oxlint --fix
oxfmt --write
oxlint --deny-warnings
oxfmt --check
```

Repeat the writes and compare fixture bytes after each tool so a formatter rewrite cannot hide an
earlier lint rewrite. The repository configuration lives in
[`.oxfmtrc.json`](https://github.com/lumirelle/linter-config/blob/main/.oxfmtrc.json).
