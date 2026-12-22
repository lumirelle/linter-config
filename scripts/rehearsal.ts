import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseStackReport, runCleanStackGate } from '../playground/stack-harness'
import { runFormatterGate } from './formatter-gate'

export const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url))
export const PACKAGE_ENTRY_PATH = join(REPO_ROOT, 'packages/config/dist/index.mjs')
const resolver = createRequire(join(REPO_ROOT, 'package.json'))
const OXLINT_BIN = join(dirname(resolver.resolve('oxlint/package.json')), 'bin', 'oxlint')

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

/** Runs the repository's native configuration over the repository itself. */
export function rehearseRepository(): RehearsalLint {
  const configPath = join(REPO_ROOT, 'oxlint.config.ts')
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

/** Surviving Oxlint consumer directories kept runnable until the Stack examples replace them. */
export function listOxlintExamples(): ConsumerExample[] {
  const examples: ConsumerExample[] = []
  const flavorDirectory = join(REPO_ROOT, 'playground', 'oxlint')
  for (const stack of readdirSync(flavorDirectory, { withFileTypes: true })) {
    if (!stack.isDirectory()) {
      continue
    }
    const directory = join(flavorDirectory, stack.name)
    examples.push({ name: `oxlint/${stack.name}`, directory })
  }
  return examples.toSorted((left, right) => left.name.localeCompare(right.name))
}

/** Lints every surviving Oxlint example from its own directory through the public Root entry. */
export function rehearseOxlintExamples(): RehearsalLint[] {
  return listOxlintExamples().map(example =>
    parseLint(example.name, example.directory, runOxlint(example.directory, ['.'])),
  )
}

export interface RehearsalReport {
  repository: RehearsalLint
  consumers: RehearsalLint[]
  stacks: { name: string; status: number | null; files: number; diagnostics: number }[]
  formatterGate: { changedByLint: number; changedByFormat: number }
}

/** Runs the complete native repository, example, Stack and formatter rehearsal. */
export async function runRehearsal(): Promise<RehearsalReport> {
  const repository = rehearseRepository()
  const consumers = rehearseOxlintExamples()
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
  process.stdout.write(
    `${result.name}: ${result.files} file(s), ${result.diagnostics} diagnostic(s)\n`,
  )
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const report = await runRehearsal()
  printLint(report.repository)
  for (const consumer of report.consumers) {
    printLint(consumer)
  }
  for (const stack of report.stacks) {
    process.stdout.write(
      `${stack.name}: ${stack.files} file(s), ${stack.diagnostics} diagnostic(s)\n`,
    )
    if (stack.status !== 0 || stack.diagnostics > 0) {
      process.exitCode = 1
    }
  }
  process.stdout.write(
    `formatter gate: oxlint fixed ${report.formatterGate.changedByLint} fixture(s), oxfmt formatted ${report.formatterGate.changedByFormat} fixture(s)\n`,
  )
}
