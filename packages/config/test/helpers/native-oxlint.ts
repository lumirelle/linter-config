import type { Diagnostic } from './oxlint-binary'
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { scratchDirectory } from './oxlint-binary'
import { toPosixPath } from './paths'

const PACKAGE_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const OXLINT_BIN = join(
  dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
  'bin',
  'oxlint',
)

/** The built internal staging entry that upcoming tickets expose as the public Root entry. */
export const STAGED_FACTORY_URL = pathToFileURL(join(PACKAGE_ROOT, 'dist/native.mjs')).href

/** Diagnostic filenames are relative to the project, with an optional leading `./`. */
const LEADING_DOT_SLASH = /^\.?\//u

/** `eslint(eqeqeq)` / `nextjs(no-assign-module-variable)`: a scope and the rule name inside it. */
const DIAGNOSTIC_CODE = /^([^(]+)\((.*)\)$/u

interface OxlintReport {
  diagnostics: Array<{
    code: string
    severity: string
    filename: string
    labels?: Array<{ span: { line: number; column: number } }>
  }>
  number_of_files: number
}

export interface NativeConsumerProject {
  directory: string
  remove: () => void
}

/**
 * Writes a scratch consumer project whose Oxlint configuration imports the built staged factory.
 *
 * The fixture owns its manifest and source files, so Oxlint loads exactly the configuration and
 * project contents the test describes.
 */
export function createNativeProject(
  prefix: string,
  configSource: string,
  files: Record<string, string>,
  manifest: Record<string, unknown> = { name: 'native-consumer', private: true, type: 'module' },
): NativeConsumerProject {
  const { directory, remove } = scratchDirectory(prefix)
  writeFileSync(join(directory, 'package.json'), JSON.stringify(manifest, null, 2))
  for (const [file, contents] of Object.entries(files)) {
    const path = join(directory, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, contents)
  }
  writeFileSync(join(directory, 'oxlint.config.mjs'), configSource)
  return { directory, remove }
}

/** Runs real Oxlint 1.98 over a native consumer project and returns normalized diagnostics. */
export function lintNativeProject(
  directory: string,
  patterns: string[] = ['src'],
): { status: number | null; diagnostics: Diagnostic[]; files: number } {
  const result = spawnSync(
    process.execPath,
    [OXLINT_BIN, '--config', join(directory, 'oxlint.config.mjs'), '--format', 'json', ...patterns],
    { cwd: directory, encoding: 'utf8' },
  )
  if (result.status !== 0 && result.status !== 1) {
    throw new Error(`oxlint exited with ${result.status}: ${result.stderr}`)
  }

  const report = JSON.parse(result.stdout.slice(result.stdout.indexOf('{'))) as OxlintReport
  return {
    status: result.status,
    files: report.number_of_files,
    diagnostics: report.diagnostics
      .map(diagnostic => {
        const label = diagnostic.labels?.[0]?.span
        return {
          file: toPosixPath(diagnostic.filename).replace(LEADING_DOT_SLASH, ''),
          ruleId: ruleIdOf(diagnostic.code),
          severity: diagnostic.severity,
          line: label?.line ?? 0,
          column: label?.column ?? 0,
        }
      })
      .sort(
        (left, right) =>
          left.file.localeCompare(right.file)
          || left.line - right.line
          || left.column - right.column
          || left.ruleId.localeCompare(right.ruleId),
      ),
  }
}

/** `eslint(eqeqeq)` -> `eqeqeq`, `nextjs(no-assign-module-variable)` -> `nextjs/no-assign-module-variable`. */
function ruleIdOf(code: string): string {
  const match = DIAGNOSTIC_CODE.exec(code)
  if (!match) {
    throw new Error(`Oxlint reported an unexpected diagnostic code "${code}".`)
  }
  const [, scope, rule] = match as unknown as [string, string, string]
  return scope === 'eslint' ? rule : `${scope}/${rule}`
}
