import type { StackCatalog, StackExample } from './stacks'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import process from 'node:process'
import {
  normalizeOxlintReport,
  parseOxlintReportJson,
  requireOxlintReport,
} from '../scripts/oxlint-report'
import { createStackCatalog } from './stacks'

const OXLINT_BIN = join(
  dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
  'bin',
  'oxlint',
)

export interface StackDiagnostic {
  file: string
  ruleId: string
  severity: string
  line: number
  column: number
}

export interface StackLintResult {
  status: number | null
  files: number
  diagnostics: StackDiagnostic[]
  stdout: string
  stderr: string
}

export interface StackGateResult extends StackLintResult {
  name: string
}

function reportName(name: string): string {
  return `Stack example "${name}"`
}

/** Parses a JSON Oxlint report into normalized diagnostics relative to `cwd`. */
export function parseStackReport(
  stdout: string,
  cwd: string,
): { files: number; diagnostics: StackDiagnostic[] } {
  return normalizeOxlintReport(parseOxlintReportJson(stdout, 'Oxlint'), cwd)
}

/**
 * Lints one Stack example from its own directory with real Oxlint.
 *
 * Discovery uses the example's `oxlint.config.ts` (including nested configs where a Stack ships
 * them) and treats any warning as a failure through `--deny-warnings`.
 */
export function lintStackExample(
  example: StackExample,
  patterns: string[] = ['.'],
): StackLintResult {
  const result = spawnSync(
    process.execPath,
    [OXLINT_BIN, '--deny-warnings', '--format', 'json', ...patterns],
    { cwd: example.directory, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  )
  const stdout = result.stdout ?? ''
  const stderr = result.stderr ?? ''
  const { status, report } = requireOxlintReport(reportName(example.name), {
    status: result.status,
    stdout,
    stderr,
  })
  return {
    status,
    stdout,
    stderr,
    ...normalizeOxlintReport(report, example.directory),
  }
}

/** Runs the clean-example gate over every registered Stack example. */
export async function runCleanStackGate(
  catalog: StackCatalog = createStackCatalog(),
): Promise<StackGateResult[]> {
  const examples = await catalog.list()
  const results: StackGateResult[] = []
  for (const example of examples) {
    results.push({ name: example.name, ...lintStackExample(example) })
  }
  return results
}
