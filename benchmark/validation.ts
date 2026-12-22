export interface OxlintProcessResult {
  status: number | null
  stdout: string
  stderr: string
  error?: Error
}

interface OxlintReport {
  number_of_files: number
  diagnostics: unknown[]
  [key: string]: unknown
}

export interface ValidationContext {
  arm: string
  phase: string
  round: number
  expectedFiles: number
}

export interface ValidatedRun {
  files: number
  diagnostics: number
}

function contextLabel(context: ValidationContext): string {
  return `${context.phase} round ${context.round} arm ${context.arm}`
}

function isOxlintReport(value: unknown): value is OxlintReport {
  return (
    typeof value === 'object'
    && value !== null
    && typeof (value as { number_of_files?: unknown }).number_of_files === 'number'
    && Array.isArray((value as { diagnostics?: unknown }).diagnostics)
  )
}

/**
 * Validates one Oxlint run before its timing is accepted into evidence.
 *
 * Requires a clean process launch, exit status 0, a JSON report with the exact expected file count
 * and zero diagnostics. Configuration errors, missing reports and unexpected findings fail
 * visibly with the phase, round and arm named.
 */
export function validateOxlintResult(
  result: OxlintProcessResult,
  context: ValidationContext,
): ValidatedRun {
  const label = contextLabel(context)
  if (result.error) {
    throw new Error(`${label}: process error: ${result.error.message}`)
  }
  const stdout = result.stdout.trim()
  if (!stdout.startsWith('{')) {
    throw new Error(
      `${label}: no JSON report (exit status ${result.status}): ${result.stderr.trim() || stdout || '(empty stdout)'}`,
    )
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(stdout)
  } catch (error) {
    throw new Error(
      `${label}: invalid JSON report: ${error instanceof Error ? error.message : String(error)}\n${stdout}`,
      { cause: error },
    )
  }
  if (!isOxlintReport(parsed)) {
    throw new Error(`${label}: malformed report: ${stdout}`)
  }
  if (result.status !== 0) {
    const stderr = result.stderr.trim()
    throw new Error(
      `${label}: exited with status ${result.status} (${parsed.number_of_files} files, ${parsed.diagnostics.length} diagnostics)${stderr ? `: ${stderr}` : ''}`,
    )
  }
  if (parsed.number_of_files !== context.expectedFiles) {
    throw new Error(
      `${label}: expected ${context.expectedFiles} files, examined ${parsed.number_of_files}`,
    )
  }
  if (parsed.diagnostics.length > 0) {
    throw new Error(
      `${label}: expected zero diagnostics, received ${parsed.diagnostics.length}: ${JSON.stringify(parsed.diagnostics.slice(0, 3))}`,
    )
  }
  return { files: parsed.number_of_files, diagnostics: parsed.diagnostics.length }
}
