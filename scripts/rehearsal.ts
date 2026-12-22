import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { runCleanStackGate } from '../playground/stack-harness'
import { requireOxlintReport } from './oxlint-report'
import { runFormatterGate } from './formatter-gate'
import { differingFiles, OXLINT_BIN, REPO_ROOT } from './tooling'

export { PACKAGE_ENTRY_PATH, REPO_ROOT } from './tooling'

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
  const { status, report } = requireOxlintReport(name, result)
  return {
    name,
    status,
    files: report.number_of_files,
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

export interface RehearsalReport {
  repository: RehearsalLint
  stacks: { name: string; status: number | null; files: number; diagnostics: number }[]
  formatterGate: { changedByLint: number; changedByFormat: number }
}

/** Runs the complete native repository, Stack and formatter rehearsal. */
export async function runRehearsal(): Promise<RehearsalReport> {
  const repository = rehearseRepository()
  const stacks = await runCleanStackGate()
  const formatter = runFormatterGate()
  const changedByLint = differingFiles(formatter.initial, formatter.lintFixFirst).length
  const changedByFormat = differingFiles(formatter.lintFixFirst, formatter.firstFormatted).length
  return {
    repository,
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
