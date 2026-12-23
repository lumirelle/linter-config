# Reproducible Oxlint Benchmark

How much time does `@lumirelle/linter-config` add to an Oxlint run? This benchmark runs
Oxlint against the same 1,000 files with three different configs. It measures the entire
CLI process, including startup, and reports the differences without imposing a fixed
performance threshold.

## Running the Benchmark

Run these commands from the repository root. The mise task builds the package first.

```sh
mise run benchmark
mise run benchmark -- --smoke
mise run benchmark -- --output path/to/evidence.json
```

The full run prints a summary and writes the results to `benchmark/evidence.json`. Run it
before a release or after you upgrade Oxlint, the backend, or the config.

Use `--smoke` to check the setup quickly. It runs each config once on a fresh directory and
once on a reused directory, with one file of each kind. It leaves `benchmark/evidence.json`
untouched unless you specify that path with `--output`.

If you've already built the package, you can run the benchmark directly:

```sh
nub benchmark/index.ts
nub benchmark/index.ts --smoke
nub benchmark/index.ts --output benchmark/evidence.json
```

## What the Benchmark Compares

| Config    | Contents of `oxlint.config.ts`                                                    |
| --------- | --------------------------------------------------------------------------------- |
| `default` | The file doesn't exist.                                                           |
| `empty`   | The file contains `export default {}`.                                            |
| `project` | The file imports `oxlint` from `@lumirelle/linter-config` and exports `oxlint()`. |

Compare `project` with `default` to measure the overall difference. Compare `project` with
`empty` to account for the time Oxlint spends loading a TypeScript config even when it
contains no rules.

Each temporary project links to the built package through `node_modules`. Its `package.json`
lists `typescript`, `react`, `vue`, and `vitest` as direct dependencies so the factory enables
those rules without installing the frameworks.

The benchmark pins Oxlint to `1.98.0` and `tsrs` to `7.1.0`. It records both versions and
the Node.js version that mise selects. The default comparison uses a single root config
with type-aware linting disabled. Record semantic linting and nested workspace runs separately
so their timings don't affect the default comparison.

## Test Files

Each full run uses 100 files of each kind: JavaScript (`.js`), TypeScript (`.ts`), TypeScript
modules (`.mts`), CommonJS (`.cjs`), JSX (`.jsx`), TSX (`.tsx`), Vue (`.vue`), Svelte
(`.svelte`), Astro (`.astro`), and Vitest tests (`.test.ts`).

The generator produces the same files on every run. Each file ends with a newline, and the
benchmark verifies that the full set totals 699,043 UTF-8 bytes.

## How Timing Works

For each measurement, the benchmark starts a new Node.js process in the temporary project:

```sh
node <oxlint-bin> -f json src
```

The timer starts just before `spawnSync` and stops when it returns. It includes Node.js and
Oxlint startup, config loading, parsing, linting, and JSON output. It excludes file creation,
config changes, result validation, and cleanup. The command uses Oxlint's default thread count
and config discovery, with no lint cache.

### Fresh and Warm Runs

- **Fresh:** Each config runs six times. Every run gets an identical copy of the files at a
  new path. The benchmark doesn't flush the operating system's disk cache.
- **Warm:** Each config runs once to warm up, then 24 more times in the same directory.
  The benchmark excludes the warm-up runs from the results. Each run still starts a new process.

Each round runs all three configs. To keep the order from favoring one config, the benchmark
uses each of the six possible orders once in the fresh rounds and four times in the warm rounds.

### Isolation and Validation

Before timing begins, the benchmark checks the parent directories for Oxlint configs that
could affect the results. It stops if it finds one. It removes temporary directories even
when a run fails.

The benchmark accepts a measurement only if the process starts successfully, exits with
status `0`, and produces a valid JSON report with the expected file count and no diagnostics.
If a check fails, the error identifies the phase, round, and config.

## Reading the Results

Start with `summary` in `benchmark/evidence.json`. For each config and phase, it reports
the median, nearest-rank 95th percentile (`p95`), minimum, maximum, range, and sample count.

`projectMinusDefault` and `projectMinusEmpty` show the difference in milliseconds between
the two runs in each round. A positive value means the project config took longer.
The benchmark calculates these differences before summarizing them, so the median difference
can differ from the difference between the two medians.

Before comparing results from different runs, check the supporting data:

- `environment` records the operating system, CPU, tool versions, and package entry path.
- `corpus` records file counts, file types, byte size, and the temporary project's manifest.
- `commands` records executable paths, arguments, and config contents.
- `repetitions` and `conditions` describe the run order, directory reuse, and timing boundaries.
- `rawSamples` records each run's phase, round, config, elapsed time, exit status, file count,
  and diagnostic count.
- `schemaVersion`, `mode`, `scenario`, and `generatedAt` identify the report format and run.

## Running the Tests

Run `nub exec vitest run benchmark` to check file generation, timing statistics, run order,
validation, cleanup, and a real smoke run. The repository's `mise run test` task also runs
these tests.
