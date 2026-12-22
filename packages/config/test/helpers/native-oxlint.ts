import type { Diagnostic } from './oxlint-binary'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { scratchDirectory } from './oxlint-binary'
import { toPosixPath } from './paths'

const PACKAGE_ROOT = fileURLToPath(new URL('../../', import.meta.url))
export const NATIVE_OXLINT_BIN = join(
  dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
  'bin',
  'oxlint',
)

/** The built public Root entry consumed by external fixtures through the package contract. */
export const PACKAGE_ENTRY_URL = pathToFileURL(join(PACKAGE_ROOT, 'dist/index.mjs')).href

/** Type-aware backends supported by Oxlint and installed for the semantic test matrix. */
export type NativeBackend = 'tsrs' | 'oxlint-tsgolint'

const BACKEND_BINARIES: Record<NativeBackend, string> = {
  'tsrs': 'tsrs-lint',
  'oxlint-tsgolint': 'tsgolint',
}

function workspaceBin(name: string): string {
  const extensions = process.platform === 'win32' ? ['.cmd', '.exe', ''] : ['']
  let directory = import.meta.dirname
  while (true) {
    for (const extension of extensions) {
      const candidate = join(directory, 'node_modules', '.bin', `${name}${extension}`)
      if (existsSync(candidate)) {
        return candidate
      }
    }
    const parent = dirname(directory)
    if (parent === directory) {
      throw new Error(`Could not find the workspace executable "${name}".`)
    }
    directory = parent
  }
}

function installedBackendBin(backend: NativeBackend): string {
  const resolve = createRequire(import.meta.url)
  if (backend === 'tsrs') {
    resolve.resolve('tsrs/package.json')
  } else {
    resolve.resolve('oxlint-tsgolint/package.json')
  }
  return workspaceBin(BACKEND_BINARIES[backend])
}

/** Environment overrides that make Oxlint run a specific installed type-aware backend. */
export function nativeBackendEnvironment(backend: NativeBackend): NodeJS.ProcessEnv {
  return { OXLINT_TSGOLINT_PATH: installedBackendBin(backend) }
}

/** Diagnostic filenames are relative to the project, with an optional leading `./`. */
const LEADING_DOT_SLASH = /^\.?\//u

/** `eslint(eqeqeq)` / `nextjs(no-assign-module-variable)`: a scope and the rule name inside it. */
const DIAGNOSTIC_CODE = /^([^(]+)\((.*)\)$/u

/** Some Oxlint diagnostics omit `code`; their rule page URL still identifies the rule. */
const RULE_URL = /\/rules\/([^/]+)\/([^/]+?)(?:\.html)?$/u

/** A diagnostic code that already uses the canonical `scope/rule` form. */
const SCOPED_RULE_ID = /^[a-z0-9-]+\/[a-z0-9-]+$/iu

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

export interface NativeConsumerProject {
  directory: string
  remove: () => void
}

/**
 * Writes a scratch consumer project whose Oxlint configuration imports the built public Root entry.
 *
 * The fixture owns its manifest and source files, so Oxlint loads exactly the configuration and
 * project contents the test describes.
 */
const DEFAULT_MANIFEST = { name: 'native-consumer', private: true, type: 'module' }

export function createNativeProject(
  prefix: string,
  configSource: string,
  files: Record<string, string>,
  manifest: Record<string, unknown> = DEFAULT_MANIFEST,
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

export interface NativeOxlintResult {
  status: number | null
  stdout: string
  stderr: string
}

/** Runs the real Oxlint binary with raw arguments for CLI, nested and editor scenarios. */
export function runNativeOxlint(
  directory: string,
  args: string[],
  cwd: string = directory,
  env?: NodeJS.ProcessEnv,
): NativeOxlintResult {
  const result = spawnSync(process.execPath, [NATIVE_OXLINT_BIN, ...args], {
    cwd,
    encoding: 'utf8',
    env: env ? { ...process.env, ...env } : process.env,
  })
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  }
}

/** Normalizes a JSON Oxlint report's diagnostics. */
function parseNativeReport(
  stdout: string,
  cwd: string,
): {
  diagnostics: Diagnostic[]
  files: number
} {
  const report = JSON.parse(stdout.slice(stdout.indexOf('{'))) as OxlintReport
  return {
    files: report.number_of_files,
    diagnostics: report.diagnostics
      .map(diagnostic => {
        const label = diagnostic.labels?.[0]?.span
        const file = isAbsolute(diagnostic.filename)
          ? toPosixPath(relative(cwd, diagnostic.filename))
          : toPosixPath(diagnostic.filename).replace(LEADING_DOT_SLASH, '')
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

/** Runs real Oxlint 1.98 over a native workspace and returns normalized diagnostics. */
export function lintNativeWorkspace(
  directory: string,
  args: string[],
  cwd: string = directory,
  env?: NodeJS.ProcessEnv,
): { status: number | null; diagnostics: Diagnostic[]; files: number } {
  const result = runNativeOxlint(directory, ['--format', 'json', ...args], cwd, env)
  if (result.status !== 0 && result.status !== 1) {
    throw new Error(`oxlint exited with ${result.status}: ${result.stderr}${result.stdout}`)
  }
  return {
    status: result.status,
    ...parseNativeReport(result.stdout, cwd),
  }
}

/** Runs real Oxlint 1.98 over a native consumer project and returns normalized diagnostics. */
export function lintNativeProject(
  directory: string,
  patterns: string[] = ['src'],
  env?: NodeJS.ProcessEnv,
): { status: number | null; diagnostics: Diagnostic[]; files: number } {
  return lintNativeWorkspace(
    directory,
    ['--config', join(directory, 'oxlint.config.mjs'), ...patterns],
    directory,
    env,
  )
}

/**
 * `eslint(eqeqeq)` -> `eqeqeq`, `nextjs(no-assign-module-variable)` -> `nextjs/no-assign-module-variable`.
 *
 * Oxlint 1.98 can omit `code` on a report entry (for example `typescript/no-redeclare`), so derive
 * the rule from the rule documentation URL when that happens.
 */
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
