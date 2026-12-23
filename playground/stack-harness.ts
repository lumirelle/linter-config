import type { NormalizedDiagnostic } from '../scripts/oxlint-report'
import type { StackCatalog, StackExample } from './stacks'
import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { normalizeOxlintReport, requireOxlintReport } from '../scripts/oxlint-report'
import { OXLINT_BIN } from '../scripts/tooling'
import { createStackCatalog } from './stacks'

export interface StackLintResult {
  status: number | null
  files: number
  diagnostics: NormalizedDiagnostic[]
  stdout: string
  stderr: string
}

export interface StackGateResult extends StackLintResult {
  name: string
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
  const { status, report } = requireOxlintReport(`Stack example "${example.name}"`, {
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
