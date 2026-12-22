import { isAbsolute, relative } from 'node:path'

export interface OxlintProcessResult {
  status: number | null
  stdout: string
  stderr: string
  error?: Error
}

export interface OxlintReportDiagnostic {
  code?: string
  message?: string
  severity: string
  filename: string
  url?: string
  labels?: { span: { line: number; column: number } }[]
}

export interface OxlintReport {
  diagnostics: OxlintReportDiagnostic[]
  number_of_files: number
  [key: string]: unknown
}

export interface NormalizedDiagnostic {
  file: string
  ruleId: string
  severity: string
  line: number
  column: number
}

const LEADING_DOT_SLASH = /^\.?\//u
const DIAGNOSTIC_CODE = /^([^(]+)\((.*)\)$/u
const RULE_URL = /\/rules\/([^/]+)\/([^/]+?)(?:\.html)?$/u
const SCOPED_RULE_ID = /^[a-z0-9-]+\/[a-z0-9-]+$/iu

function isOxlintReport(value: unknown): value is OxlintReport {
  return (
    typeof value === 'object'
    && value !== null
    && typeof (value as { number_of_files?: unknown }).number_of_files === 'number'
    && Array.isArray((value as { diagnostics?: unknown }).diagnostics)
  )
}

/** Converts one diagnostic to the package's stable `scope/rule` spelling. */
export function normalizeOxlintRuleId(diagnostic: {
  code?: string
  message?: string
  url?: string
}): string {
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

export interface ParseOxlintReportOptions {
  /** Builds the error for output without a JSON report; defaults to a labelled message. */
  noReport?: () => string
}

/** Parses and validates an Oxlint JSON report from CLI stdout. */
export function parseOxlintReportJson(
  stdout: string,
  label: string,
  options: ParseOxlintReportOptions = {},
): OxlintReport {
  const trimmed = stdout.trim()
  const start = trimmed.indexOf('{')
  if (start === -1) {
    throw new Error(options.noReport?.() ?? `${label}: no JSON report`)
  }
  const text = trimmed.slice(start)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new Error(
      `${label}: invalid JSON report: ${error instanceof Error ? error.message : String(error)}\n${text}`,
      { cause: error },
    )
  }
  if (!isOxlintReport(parsed)) {
    throw new Error(`${label}: malformed report: ${text}`)
  }
  return parsed
}

/** Validates an Oxlint run whose exit status may report lint findings (0 or 1). */
export function requireOxlintReport(
  name: string,
  result: OxlintProcessResult,
): { status: number; report: OxlintReport } {
  if (result.status !== 0 && result.status !== 1) {
    throw new Error(
      `Oxlint failed for ${name} with status ${result.status}: ${result.stderr}${result.stdout}`,
    )
  }
  const report = parseOxlintReportJson(result.stdout, name, {
    noReport: () => `Oxlint produced no JSON report for ${name}: ${result.stderr}`,
  })
  return { status: result.status, report }
}

/** Normalizes an Oxlint report's diagnostics relative to `cwd`. */
export function normalizeOxlintReport(
  report: OxlintReport,
  cwd: string,
): { files: number; diagnostics: NormalizedDiagnostic[] } {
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
          ruleId: normalizeOxlintRuleId(diagnostic),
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
