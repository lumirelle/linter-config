# Native Oxlint Coordination

The native factory coordinates type-aware rule selection between root and nested Oxlint configs. Both options are emitted only when explicitly supplied, including `false`. Oxlint owns discovery, validation and backend resolution.

## Shared Registry and Evaluation Order

For nested configs, use this package in the root config and set `typeAware` on the factory. The factory records this setting on `globalThis` in Oxlint's JavaScript runtime. Nested configs use that record to select rules, not to enable semantic linting. This requires a compatible registry protocol and a shared JavaScript context.

The root config must evaluate first. The registry is keyed by the normalized calling config location (real path, platform case and forward slashes) under a shared `Symbol.for` protocol, so compatible package copies share state. Evaluation overwrites explicit `typeAware` values and evicts omitted ones. Ancestor lookup validates cached candidates against inode, size, nanosecond modification time and nanosecond change time, discarding missing or revised config files. There are no timers, watchers, root imports or working-directory inference.

Selection uses the resolved root `typeAware` setting or an exact `--type-aware` token in `process.argv.slice(2)` before the first `--`. It never changes the emitted default and never selects from `typeCheck` or `--type-check`. Local target detection remains local, and nested configs never emit inherited root options. A nested config that sets either root-only option is rejected by Oxlint, even when the value is `false`.

See the [Oxlint nested configuration reference](https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect).

## Known Limits

- **Shared context:** A compatible registry protocol and a shared JavaScript context are required. Isolated contexts, workers or separate runtimes cannot see another context's record, and cache refresh cannot bridge them.
- **Evaluation order:** The root config must evaluate before nested configs. If a nested config is evaluated first, or the root did not evaluate in the same context, conditional replacements use the nested default or the CLI token.
- **Independent child invocation:** Running Oxlint from a child directory may load only the child config in a fresh process; the root record is then absent until the root evaluates in that process.
- **Native roots:** A root config that bypasses this factory does not write a registry record. Changing a factory root into a native config invalidates the old revision, so nested selection falls back to its default rather than reading the native root's options.
- **Protocol mismatch:** Package copies using a different registry protocol version do not share state; each protocol has its own registry.
- **Wrappers:** A helper module that calls the factory is not a configuration file. The factory prefers the calling config frame when available, but wrappers may not forward CLI arguments or preserve the original config location; pass the setting in the root config itself.
- **Editor and Composer changes:** Editor language servers that launch outside the workspace still resolve a config from the edited document, but reloads depend on Oxlint re-evaluating the config in a shared context. The registry records factory evaluation input; later Composer edits or editor-side option changes do not rewrite a root record or emit inherited options. Metadata validation also cannot observe arbitrary dependency changes, only the config file's revision.
- **Backend and project references:** The factory does not install or resolve a type-aware backend, crawl workspaces or manage project references. Unmatched files, project references and backend initialization failures remain Oxlint and backend concerns.
