## Agent Skills

### Issue Tracker

Issues live in GitHub Issues for `lumirelle/linter-config`, driven by the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage Labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain Docs

Single-context: root `GLOSSARY.md` and any future ADRs under `docs/adr/`. The historical ADRs were
retired at the native cutover; Git retains history. See `docs/agents/domain.md`.

### Language

All documentation, code comments, issue text, and commit messages are written in English.

## Repository

`@lumirelle/linter-config` is a single native Oxlint configuration package in `packages/config/`.
Its Root entry (`.`) exports the default and named `oxlint` factories and public option types; there
are no linter subpaths. Oxlint checks code and Oxfmt owns formatting.

- **Active docs:** the shared README is `packages/config/README.md` (the root `README.md` is a
  symlink), the domain terms live in `GLOSSARY.md`, and the VitePress site lives under `docs/` with
  user guides in `docs/guide/`.
- **Build before consuming exports:** install with `nub install`, then build with `mise run build`.
  Self-hosted checks, tests and examples import the built Root entry.
- **Checks and tests:** run `mise run check` for the hk checks, `mise run test` for Vitest,
  `mise run docs build` for the documentation site, and `mise run formatter-gate` for the
  Oxlint/Oxfmt handoff.
- **Architecture:** native configuration, detection, scopes and semantic coordination live in
  `packages/config/src/native/`. The approved rule inventory is
  `packages/config/src/native/rules.ts`; keep one inventory rather than generated rule tables.
- **Examples:** runnable Stack examples live under `playground/<stack>/`; `playground/README.md`
  describes the layout and tasks.
- **Alpha contract:** the next major version is still in alpha testing. Keep the CAUTION alert in
  the shared README until release.
