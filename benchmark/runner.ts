import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, release, tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import {
  CORPUS_BYTES,
  CORPUS_FILES_PER_TYPE,
  CORPUS_KINDS,
  CORPUS_MANIFEST,
  createCorpus,
} from './corpus'
import {
  assertNoInheritedConfigs,
  createCorpusFixture,
  resolveBackend,
  resolveBuiltProject,
  resolveOxlint,
} from './fixture'
import {
  ARM_NAMES,
  FRESH_ROUNDS,
  ORDERS,
  PRIME_RUNS_PER_ARM,
  WARM_ROUNDS,
  orderForRound,
} from './schedule'
import type { Arm } from './schedule'
import type { SampleStats } from './stats'
import { summarize, summarizePairedDelta } from './stats'
import type { OxlintProcessResult } from './validation'
import { validateOxlintResult } from './validation'

type Phase = 'fresh' | 'warm'

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))
const CONFIG_FILE_NAME = 'oxlint.config.ts'

const SMOKE_FILES_PER_TYPE = 1
const SMOKE_FRESH_ROUNDS = 1
const SMOKE_WARM_ROUNDS = 1

/** Configuration file contents for each arm; `null` means no configuration file exists. */
const ARM_CONFIGS: Readonly<Record<Arm, string | null>> = {
  default: null,
  empty: 'export default {}',
  project: "import oxlint from '@lumirelle/linter-config'\nexport default oxlint()",
}

export interface BenchmarkRunOptions {
  smoke?: boolean
  filesPerType?: number
  freshRounds?: number
  warmRounds?: number
}

interface RawSample {
  phase: Phase
  round: number
  arm: Arm
  ms: number
  exitStatus: number
  files: number
  diagnostics: number
}

interface PhaseSummary {
  arms: Record<Arm, SampleStats>
  pairedDeltas: {
    projectMinusDefault: SampleStats
    projectMinusEmpty: SampleStats
  }
}

interface EnvironmentEvidence {
  platform: string
  osRelease: string
  cpu: string
  logicalCpus: number
  node: string
  oxlint: string
  oxlintCli: string
  backend: { name: string; version: string }
  linterConfig: { version: string; entry: string }
}

interface CorpusEvidence {
  filesPerType: number
  fileCount: number
  bytes: number
  kinds: string[]
  manifest: typeof CORPUS_MANIFEST
}

interface CommandsEvidence {
  benchmark: string
  lint: {
    template: string
    executable: string
    oxlintBinary: string
    args: string[]
    cwd: string
  }
  configs: Record<Arm, string | null>
}

interface RepetitionsEvidence {
  arms: Arm[]
  fresh: {
    rounds: number
    observationsPerArm: number
    newTreePerObservation: true
  }
  warm: {
    rounds: number
    observationsPerArm: number
    excludedPrimeRunsPerArm: number
    treeReused: true
  }
  rotation: {
    orders: Arm[][]
    fresh: string
    warm: string
  }
}

interface ConditionsEvidence {
  process: string
  filesystem: {
    fresh: string
    warm: string
  }
  isolation: string
  timing: string
  scenarioSeparation: string
}

export interface BenchmarkEvidence {
  schemaVersion: 1
  mode: 'full' | 'smoke'
  scenario: 'default'
  generatedAt: string
  environment: EnvironmentEvidence
  corpus: CorpusEvidence
  commands: CommandsEvidence
  repetitions: RepetitionsEvidence
  summary: Record<Phase, PhaseSummary>
  rawSamples: RawSample[]
  conditions: ConditionsEvidence
}

function positiveInteger(name: string, value: number): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer, received ${value}.`)
  }
  return value
}

function writeArmConfig(directory: string, arm: Arm): void {
  const configPath = join(directory, CONFIG_FILE_NAME)
  rmSync(configPath, { force: true })
  const source = ARM_CONFIGS[arm]
  if (source !== null) {
    writeFileSync(configPath, `${source}\n`)
  }
}

function oxlintCliVersion(binaryPath: string): string {
  const result = spawnSync(process.execPath, [binaryPath, '--version'], {
    encoding: 'utf8',
    timeout: 30_000,
  })
  if (result.error || result.status !== 0) {
    throw new Error(
      `Could not read the Oxlint CLI version: ${result.error?.message ?? result.stderr ?? result.stdout}`,
    )
  }
  return (result.stdout ?? '').trim()
}

interface MeasuredRun {
  ms: number
  exitStatus: number
  files: number
  diagnostics: number
}

function measureRun(
  directory: string,
  arm: Arm,
  phase: Phase | 'prime',
  round: number,
  oxlintBinary: string,
  expectedFiles: number,
): MeasuredRun {
  writeArmConfig(directory, arm)
  const start = performance.now()
  const result = spawnSync(process.execPath, [oxlintBinary, '-f', 'json', 'src'], {
    cwd: directory,
    encoding: 'utf8',
    timeout: 30_000,
    maxBuffer: 16 * 1024 * 1024,
  })
  const ms = performance.now() - start
  const processResult: OxlintProcessResult = {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    ...(result.error ? { error: result.error } : {}),
  }
  const validated = validateOxlintResult(processResult, {
    arm,
    phase,
    round,
    expectedFiles,
  })
  return {
    ms,
    exitStatus: result.status ?? 0,
    files: validated.files,
    diagnostics: validated.diagnostics,
  }
}

function rotationOrders(): Arm[][] {
  const orders: Arm[][] = []
  for (const order of ORDERS) {
    orders.push([...order])
  }
  return orders
}

function summarizePhase(samples: readonly RawSample[], phase: Phase): PhaseSummary {
  const filtered = samples.filter(sample => sample.phase === phase)
  const arms = {} as Record<Arm, SampleStats>
  for (const arm of ARM_NAMES) {
    const values = filtered.filter(sample => sample.arm === arm).map(sample => sample.ms)
    if (values.length === 0) {
      throw new Error(`No ${phase} samples were collected for arm "${arm}".`)
    }
    arms[arm] = summarize(values)
  }
  const byRound = new Map<number, Partial<Record<Arm, number>>>()
  for (const sample of filtered) {
    const entry = byRound.get(sample.round) ?? {}
    entry[sample.arm] = sample.ms
    byRound.set(sample.round, entry)
  }
  const rounds = [...byRound.keys()].toSorted((left, right) => left - right)
  const pairs = (valueArm: Arm, baselineArm: Arm): { value: number; baseline: number }[] =>
    rounds.map(round => {
      const entry = byRound.get(round)!
      const value = entry[valueArm]
      const baseline = entry[baselineArm]
      if (value === undefined || baseline === undefined) {
        throw new Error(
          `Missing ${phase} round ${round} sample for paired ${valueArm}/${baselineArm} delta.`,
        )
      }
      return { value, baseline }
    })
  return {
    arms,
    pairedDeltas: {
      projectMinusDefault: summarizePairedDelta(pairs('project', 'default')),
      projectMinusEmpty: summarizePairedDelta(pairs('project', 'empty')),
    },
  }
}

/**
 * Runs the reproducible single-root default benchmark and returns its JSON evidence document.
 *
 * Full runs generate a 1,000-file fixture for six fresh observations per arm and a single warm tree
 * for 24 warm observations per arm after one excluded prime run per arm. Smoke runs use one file
 * per kind and one fresh and one warm round.
 */
export function runBenchmark(options: BenchmarkRunOptions = {}): BenchmarkEvidence {
  const smoke = options.smoke === true
  const filesPerType = positiveInteger(
    'filesPerType',
    options.filesPerType ?? (smoke ? SMOKE_FILES_PER_TYPE : CORPUS_FILES_PER_TYPE),
  )
  const freshRounds = positiveInteger(
    'freshRounds',
    options.freshRounds ?? (smoke ? SMOKE_FRESH_ROUNDS : FRESH_ROUNDS),
  )
  const warmRounds = positiveInteger(
    'warmRounds',
    options.warmRounds ?? (smoke ? SMOKE_WARM_ROUNDS : WARM_ROUNDS),
  )

  const sources = createCorpus(filesPerType)
  const expectedFiles = sources.size
  const bytes = [...sources.values()].reduce(
    (total, contents) => total + Buffer.byteLength(contents),
    0,
  )
  if (filesPerType === CORPUS_FILES_PER_TYPE && bytes !== CORPUS_BYTES) {
    throw new Error(
      `Full benchmark corpus drifted: expected ${CORPUS_BYTES} bytes, generated ${bytes}.`,
    )
  }

  const project = resolveBuiltProject()
  const oxlint = resolveOxlint()
  const backend = resolveBackend()
  const cliVersion = oxlintCliVersion(oxlint.binaryPath)
  const scratch = realpathSync(mkdtempSync(join(realpathSync(tmpdir()), 'lumirelle-benchmark-')))
  const samples: RawSample[] = []

  try {
    assertNoInheritedConfigs(scratch)
    for (let round = 0; round < freshRounds; round++) {
      for (const arm of orderForRound(round)) {
        const fixture = createCorpusFixture(
          scratch,
          `fresh-${round}-${arm}`,
          sources,
          project.packageDirectory,
        )
        try {
          const measured = measureRun(
            fixture.directory,
            arm,
            'fresh',
            round,
            oxlint.binaryPath,
            expectedFiles,
          )
          samples.push({ phase: 'fresh', round, arm, ...measured })
        } finally {
          fixture.remove()
        }
      }
    }

    const warmFixture = createCorpusFixture(scratch, 'warm', sources, project.packageDirectory)
    try {
      for (let prime = 0; prime < PRIME_RUNS_PER_ARM; prime++) {
        for (const arm of ARM_NAMES) {
          measureRun(warmFixture.directory, arm, 'prime', prime, oxlint.binaryPath, expectedFiles)
        }
      }
      for (let round = 0; round < warmRounds; round++) {
        for (const arm of orderForRound(round)) {
          const measured = measureRun(
            warmFixture.directory,
            arm,
            'warm',
            round,
            oxlint.binaryPath,
            expectedFiles,
          )
          samples.push({ phase: 'warm', round, arm, ...measured })
        }
      }
    } finally {
      warmFixture.remove()
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true, maxRetries: 4 })
  }

  const cpu = cpus()[0]?.model.trim() || 'unknown'
  const entry = relative(REPO_ROOT, project.entryPath).replaceAll('\\', '/')
  return {
    schemaVersion: 1,
    mode: smoke ? 'smoke' : 'full',
    scenario: 'default',
    generatedAt: new Date().toISOString(),
    environment: {
      platform: process.platform,
      osRelease: release(),
      cpu,
      logicalCpus: cpus().length,
      node: process.version,
      oxlint: oxlint.version,
      oxlintCli: cliVersion,
      backend,
      linterConfig: {
        version: project.version,
        entry,
      },
    },
    corpus: {
      filesPerType,
      fileCount: expectedFiles,
      bytes,
      kinds: [...CORPUS_KINDS],
      manifest: CORPUS_MANIFEST,
    },
    commands: {
      benchmark: 'mise run benchmark',
      lint: {
        template: 'node <oxlint-bin> -f json src',
        executable: process.execPath,
        oxlintBinary: oxlint.binaryPath,
        args: ['-f', 'json', 'src'],
        cwd: 'isolated fixture root',
      },
      configs: { ...ARM_CONFIGS },
    },
    repetitions: {
      arms: [...ARM_NAMES],
      fresh: {
        rounds: freshRounds,
        observationsPerArm: freshRounds,
        newTreePerObservation: true,
      },
      warm: {
        rounds: warmRounds,
        observationsPerArm: warmRounds,
        excludedPrimeRunsPerArm: PRIME_RUNS_PER_ARM,
        treeReused: true,
      },
      rotation: {
        orders: rotationOrders(),
        fresh: 'orders[round % 6]',
        warm: 'orders[round % 6]',
      },
    },
    summary: {
      fresh: summarizePhase(samples, 'fresh'),
      warm: summarizePhase(samples, 'warm'),
    },
    rawSamples: samples,
    conditions: {
      process:
        'Each observation launches a new Node.js process running the Oxlint CLI. Timing wraps synchronous spawnSync with performance.now(), so it includes Node/Oxlint startup, configuration loading, parsing, linting and JSON report output; runner setup and validation are outside the timed interval.',
      filesystem: {
        fresh:
          'Each fresh observation uses a newly generated identical fixture tree at a new path under the OS temporary directory. Fresh means a cold process and fresh path, not an OS disk-cache flush.',
        warm: 'One fixture tree is generated once, then one excluded prime run per arm executes before warm observations reuse that same tree. Every warm observation still launches a new process.',
      },
      isolation:
        'The scratch directory ancestry is checked for Oxlint configuration files before running. Every fixture lives under the OS temporary directory and all scratch trees are removed after the run.',
      timing:
        'Writing or removing the root config file happens outside the timed interval. No -c flag, custom thread count or lint cache is used.',
      scenarioSeparation:
        'This evidence covers only the default single-root comparison of no config, empty TypeScript config and the built public factory. Semantic (type-aware/compiler) and nested-workspace scenarios must be run and recorded separately, never merged into this default comparison.',
    },
  }
}
