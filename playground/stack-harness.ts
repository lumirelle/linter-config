import type { StackCatalog, StackExample } from './stacks'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative } from 'node:path'
import process from 'node:process'
import { createStackCatalog } from './stacks'

const OXLINT_BIN = join(
  dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
  'bin',
  'oxlint',
)

const LEADING_DOT_SLASH = /^\.?\//u
const DIAGNOSTIC_CODE = /^([^(]+)\((.*)\)$/u
const RULE_URL = /\/rules\/([^/]+)\/([^/]+?)(?:\.html)?$/u
const SCOPED_RULE_ID = /^[a-z0-9-]+\/[a-z0-9-]+$/iu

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

interface OxlintReport {
  diagnostics: {
    code?: string
    message?: string
    severity: string
    filename: string
    url?: string
    labels?: { span: { line: number; column: number } }[]
  }[]
  number_of_files: number
}

/** Converts one diagnostic to the package's stable `scope/rule` spelling. */
function ruleIdOf(diagnostic: { code?: string; message?: string; url?: string }): string {
  const code = diagnostic.code
  if (typeof code === 'string' && code.length > 0) {
    const match = DIAGNOSTIC_CODE.exec(code)
    if (match) {
      const [, scope, rule] = match as unknown as [string, string, string]
      return scope === 'eslint' ? rule : `${scope}/${rule}`
    }
    if (SCOPED_RULE_ID.test(code)) {
      return code
    }
  }
  if (typeof diagnostic.url === 'string') {
    const match = RULE_URL.exec(diagnostic.url)
    if (match) {
      const [, scope, rule] = match as unknown as [string, string, string]
      return scope === 'eslint' ? rule : `${scope}/${rule}`
    }
  }
  throw new Error(
    `Oxlint reported an unexpected diagnostic ${JSON.stringify({
      code: diagnostic.code,
      message: diagnostic.message,
      url: diagnostic.url,
    })}.`,
  )
}

/** Parses a JSON Oxlint report into normalized diagnostics relative to `cwd`. */
export function parseStackReport(
  stdout: string,
  cwd: string,
): { files: number; diagnostics: StackDiagnostic[] } {
  const report = JSON.parse(stdout.slice(stdout.indexOf('{'))) as OxlintReport
  return {
    files: report.number_of_files,
    diagnostics: report.diagnostics
      .map(diagnostic => {
        const label = diagnostic.labels?.[0]?.span
        const file = isAbsolute(diagnostic.filename)
          ? relative(cwd, diagnostic.filename).replaceAll('\\', '/')
          : diagnostic.filename.replaceAll('\\', '/').replace(LEADING_DOT_SLASH, '')
        return {
          file,
          ruleId: ruleIdOf(diagnostic),
          severity: diagnostic.severity,
          line: label?.line ?? 0,
          column: label?.column ?? 0,
        }
      })
      .toSorted(
        (left, right) =>
          left.file.localeCompare(right.file)
          || left.line - right.line
          || left.column - right.column
          || left.ruleId.localeCompare(right.ruleId),
      ),
  }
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
  const status = result.status
  const stdout = result.stdout ?? ''
  const stderr = result.stderr ?? ''
  if (status !== 0 && status !== 1) {
    throw new Error(
      `Oxlint failed for Stack example "${example.name}" with status ${status}: ${stderr}${stdout}`,
    )
  }
  if (!stdout.includes('{')) {
    throw new Error(`Oxlint produced no JSON report for Stack example "${example.name}": ${stderr}`)
  }
  return { status, stdout, stderr, ...parseStackReport(stdout, example.directory) }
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
