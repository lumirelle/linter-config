import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseStackReport, runCleanStackGate } from '../playground/stack-harness'
import { runFormatterGate } from './formatter-gate'

export const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url))
export const STAGED_FACTORY_PATH = join(REPO_ROOT, 'packages/config/dist/native.mjs')
const resolver = createRequire(join(REPO_ROOT, 'package.json'))
const OXLINT_BIN = join(dirname(resolver.resolve('oxlint/package.json')), 'bin', 'oxlint')
const PATH_SEGMENT_SEPARATOR = /[\\/]/u

export interface RehearsalLint {
  name: string
  status: number
  files: number
  diagnostics: number
  stderr: string
}

function runOxlint(
  cwd: string,
  args: string[],
): {
  status: number | null
  stdout: string
  stderr: string
} {
  const result = spawnSync(process.execPath, [OXLINT_BIN, '--format', 'json', ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  })
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  }
}

function parseLint(name: string, cwd: string, result: ReturnType<typeof runOxlint>): RehearsalLint {
  if (result.status !== 0 && result.status !== 1) {
    throw new Error(
      `Oxlint failed for ${name} with status ${result.status}: ${result.stderr}${result.stdout}`,
    )
  }
  if (!result.stdout.includes('{')) {
    throw new Error(`Oxlint produced no JSON report for ${name}: ${result.stderr}`)
  }
  const report = parseStackReport(result.stdout, cwd)
  return {
    name,
    status: result.status,
    files: report.files,
    diagnostics: report.diagnostics.length,
    stderr: result.stderr,
  }
}

/** Runs the staged native configuration over the repository itself. */
export function rehearseRepository(): RehearsalLint {
  const configPath = join(REPO_ROOT, 'oxlint.config.native.ts')
  return parseLint(
    'repository',
    REPO_ROOT,
    runOxlint(REPO_ROOT, ['--config', configPath, '--type-aware', '.']),
  )
}

interface ConsumerExample {
  name: string
  directory: string
}

/** Existing legacy Oxlint consumer directories kept runnable until their Stack replacements. */
export function listExistingOxlintConsumers(): ConsumerExample[] {
  const examples: ConsumerExample[] = []
  const playground = join(REPO_ROOT, 'playground')
  for (const flavor of ['oxlint', 'eslint-oxlint']) {
    const flavorDirectory = join(playground, flavor)
    if (!existsSync(flavorDirectory)) {
      continue
    }
    for (const stack of readdirSync(flavorDirectory, { withFileTypes: true })) {
      if (!stack.isDirectory()) {
        continue
      }
      const directory = join(flavorDirectory, stack.name)
      if (
        existsSync(join(directory, 'package.json'))
        && existsSync(join(directory, 'oxlint.config.ts'))
      ) {
        examples.push({ name: `${flavor}/${stack.name}`, directory })
      }
    }
  }
  return examples.sort((left, right) => left.name.localeCompare(right.name))
}

/**
 * Lints every existing Oxlint consumer with the staged native configuration.
 *
 * Each example is copied to a scratch directory whose `oxlint.config.ts` imports the staged
 * factory, so the legacy config files and their package exports stay untouched.
 */
export function rehearseExistingConsumers(): RehearsalLint[] {
  if (!existsSync(STAGED_FACTORY_PATH)) {
    throw new Error(`The staged factory is missing at ${STAGED_FACTORY_PATH}; build first.`)
  }
  return listExistingOxlintConsumers().map(example => {
    const project = mkdtempSync(join(tmpdir(), 'lumirelle-native-consumer-'))
    try {
      cpSync(example.directory, project, {
        recursive: true,
        filter: source => !source.split(PATH_SEGMENT_SEPARATOR).includes('node_modules'),
      })
      writeFileSync(
        join(project, 'oxlint.config.ts'),
        `import oxlint from ${JSON.stringify(pathToFileURL(STAGED_FACTORY_PATH).href)}

export default oxlint()
`,
      )
      return parseLint(example.name, project, runOxlint(project, ['.']))
    } finally {
      rmSync(project, { recursive: true, force: true })
    }
  })
}

export interface RehearsalReport {
  repository: RehearsalLint
  consumers: RehearsalLint[]
  stacks: Array<{ name: string; status: number | null; files: number; diagnostics: number }>
  formatterGate: { changedByLint: number; changedByFormat: number }
}

/** Runs the complete native-convention rehearsal without switching public exports. */
export async function runRehearsal(): Promise<RehearsalReport> {
  const repository = rehearseRepository()
  const consumers = rehearseExistingConsumers()
  const stacks = await runCleanStackGate()
  const formatter = runFormatterGate()
  const changedByLint = Object.keys(formatter.firstFormatted).filter(
    path => !formatter.initial[path]!.equals(formatter.lintFixFirst[path]!),
  ).length
  const changedByFormat = Object.keys(formatter.firstFormatted).filter(
    path => !formatter.lintFixFirst[path]!.equals(formatter.firstFormatted[path]!),
  ).length
  return {
    repository,
    consumers,
    stacks: stacks.map(result => ({
      name: result.name,
      status: result.status,
      files: result.files,
      diagnostics: result.diagnostics.length,
    })),
    formatterGate: { changedByLint, changedByFormat },
  }
}

function printLint(result: RehearsalLint): void {
  console.log(`${result.name}: ${result.files} file(s), ${result.diagnostics} diagnostic(s)`)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const report = await runRehearsal()
  printLint(report.repository)
  for (const consumer of report.consumers) {
    printLint(consumer)
  }
  for (const stack of report.stacks) {
    console.log(`${stack.name}: ${stack.files} file(s), ${stack.diagnostics} diagnostic(s)`)
    if (stack.status !== 0 || stack.diagnostics > 0) {
      process.exitCode = 1
    }
  }
  console.log(
    `formatter gate: oxlint fixed ${report.formatterGate.changedByLint} fixture(s), oxfmt formatted ${report.formatterGate.changedByFormat} fixture(s)`,
  )
}
