# Reproducible Oxlint Benchmark

This private workspace measures whole-process Oxlint CLI behavior on an identical deterministic
fixture for three configurations: no configuration file, an empty TypeScript configuration, and the
built public Root entry of `@lumirelle/linter-config`. The benchmark records timing evidence; it
does not enforce a machine-specific threshold.

## Commands

The mise task depends on the repository `build` task because the project arm imports the built
public Root entry at `packages/config/dist/index.mjs` through the package's `exports` map.

```sh
mise run benchmark
mise run benchmark -- --smoke
mise run benchmark -- --output path/to/evidence.json
```

The full task writes a JSON evidence document to `benchmark/evidence.json` and prints a concise
summary. The smoke mode uses a reduced ten-file corpus (one file of each kind) with one fresh round
and one warm round per arm for quick validation; it does not replace the default evidence file
unless `--output` is passed. Run the full task before releases and on relevant Oxlint, backend or
configuration upgrades.

The check can also be run directly after building:

```sh
nub benchmark/index.ts
nub benchmark/index.ts --smoke
nub benchmark/index.ts --output benchmark/evidence.json
```

## Workspace and Pinned Versions

`benchmark/` is a private, unpublished top-level workspace member. It is not matched by the
`packages/*` preview target and is skipped by recursive publishing because it is private. Its
manifest pins `oxlint` to `1.98.0` and `tsrs` to `7.1.0`, and links the workspace
`@lumirelle/linter-config` package. The Node.js version comes from the repository mise toolchain
and is recorded in each evidence document; the type-aware backend version is recorded even though
the default single-root comparison does not activate semantic linting.

## Comparison Arms

| Arm       | Fixture configuration                                                 |
| --------- | --------------------------------------------------------------------- |
| `default` | No Oxlint configuration file                                          |
| `empty`   | `oxlint.config.ts` containing `export default {}`                     |
| `project` | `oxlint.config.ts` importing `oxlint` from `@lumirelle/linter-config` |

Each fixture is a consumer project with a `node_modules/@lumirelle/linter-config` link to the built
package, so the project arm consumes the public Root entry through its package export rather than a
source path. The fixture manifest lists mock `typescript`, `react`, `vue` and `vitest`
dependencies, activating those targets without installing or building any framework.

## Fixture Corpus

The full corpus is deterministic and contains 1,000 files: 100 each of JavaScript (`.js`),
TypeScript (`.ts`), TypeScript modules (`.mts`), CommonJS (`.cjs`), JSX (`.jsx`), TSX (`.tsx`), Vue
single-file components (`.vue`), Svelte components (`.svelte`), Astro pages (`.astro`) and Vitest
TypeScript tests (`.test.ts`). The full source tree totals 699,043 UTF-8 bytes. Every source ends
with a newline; all fixtures are identical copies of this corpus.

## Measurement Protocol

Each observation launches a new Node.js process with:

```sh
node <oxlint-bin> -f json src
```

The command runs from the fixture root with no `-c` flag, no custom thread count and no lint cache.
Timing uses `performance.now()` around synchronous `spawnSync`, so it includes Node.js and Oxlint
startup, configuration loading, parsing, linting and JSON report output. Fixture creation,
configuration file writes or removals, process validation and cleanup happen outside the timed
interval.

Every observation is validated before it is accepted. The run must have no process error, exit
status 0, a JSON report with the exact expected file count and zero diagnostics. Configuration
errors, malformed or missing reports, wrong file counts and any diagnostic fail visibly with the
phase, round and arm named.

## Fresh and Warm Conditions

- **Fresh**: six observations per arm, each on a newly generated identical fixture tree at a new
  path. Fresh means a new process and fresh path, not an OS disk-cache flush.
- **Warm**: one excluded prime run per arm on one fixture tree, then 24 observations per arm reusing
  that same tree. Every observation still launches a new process.

All six arm orders (`default-empty-project`, `empty-project-default`,
`project-default-empty`, `project-empty-default`, `empty-default-project`,
`default-project-empty`) rotate equally: each order appears once across the six fresh rounds and
four times across the 24 warm rounds, using `orders[round % 6]`.

## Isolation and Cleanup

Before running, the runner walks the scratch directory's ancestors for Oxlint configuration files
(`oxlint.config.ts`, its module/CommonJS variants and `.oxlintrc.json`/`.jsonc`) and fails visibly
if one could contribute inherited settings. Fixtures are generated under the OS temporary
directory, each fresh fixture gets its own path, config files are changed outside timing, and all
scratch trees are removed in `finally` blocks even when a run fails.

## Evidence Document

The full benchmark writes a JSON document with:

- `schemaVersion`, `mode` (`full` or `smoke`), `scenario` (`default`), and `generatedAt`.
- `environment`: platform, OS release, CPU model, logical CPU count, Node.js version, Oxlint
  package and CLI versions, pinned backend name and version, and the package version and entry path.
- `corpus`: files per kind, file count, UTF-8 byte count, corpus kinds and the mock manifest. The
  full run also checks that the generated byte count still equals 699,043.
- `commands`: the benchmark task, timed Oxlint invocation template, arguments, executable paths and
  each arm's configuration text.
- `repetitions`: arms, fresh and warm rounds, excluded prime runs, tree-per-observation and
  tree-reuse flags, and the six rotation orders.
- `rawSamples`: every accepted observation with phase, round, arm, milliseconds, exit status, file
  count and diagnostic count.
- `summary`: per-phase arm statistics (`median`, nearest-rank `p95`, `min`, `max`, `range`,
  `count`) and paired deltas (`projectMinusDefault`, `projectMinusEmpty`) computed sample-wise per
  round before summarizing.
- `conditions`: explicit process and filesystem labels describing what the timing includes and how
  fresh, warm, isolation and timing boundaries are defined.

Refresh and keep the evidence document with upgrade or release verification. Compare the recorded
environment, corpus and raw samples as well as the summary; no fixed timing budget is enforced.

## Separate Semantic and Nested Scenarios

The default task measures only the three single-root default arms. Type-aware/semantic linting
(with a backend and compiler option) and nested-workspace coordination are intentionally separate
scenarios: run and record them as opt-in evidence with their own conditions and document path, and
never fold their timings into the default three-arm comparison or `benchmark/evidence.json` summary.

## Automated Tests

The benchmark package has Vitest coverage for corpus determinism and byte size, summary statistics
and paired deltas, rotation coverage, result validation, inherited configuration detection, fixture
construction and cleanup, evidence writing, workspace wiring and a real smoke run. Run them through
the repository test task (`mise run test`) or directly with `nub exec vitest run benchmark`.
