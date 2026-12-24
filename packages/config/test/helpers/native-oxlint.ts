import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import type { OxlintProcessResult } from '../../../../scripts/oxlint-report'
import { normalizeOxlintReport, parseOxlintReportJson } from '../../../../scripts/oxlint-report'
import { OXLINT_BIN, PACKAGE_ENTRY_PATH } from '../../../../scripts/tooling'
import { scratchDirectory } from './oxlint-binary'

/** The built public Root entry consumed by external fixtures through the package contract. */
export const PACKAGE_ENTRY_URL = pathToFileURL(PACKAGE_ENTRY_PATH).href

/** Type-aware backends supported by Oxlint and installed for the semantic test matrix. */
export type NativeBackend = 'tsrs' | 'oxlint-tsgolint'

const BACKEND_BINARIES: Record<NativeBackend, string> = {
  tsrs: 'tsrs-lint',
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

/** Environment overrides that make Oxlint run a specific installed type-aware backend. */
export function nativeBackendEnvironment(backend: NativeBackend): NodeJS.ProcessEnv {
  createRequire(import.meta.url).resolve(`${backend}/package.json`)
  return { OXLINT_TSGOLINT_PATH: workspaceBin(BACKEND_BINARIES[backend]) }
}

export const DEFAULT_MANIFEST = { name: 'native-consumer', private: true, type: 'module' }

export function writeWorkspaceFile(directory: string, relative: string, contents: string): string {
  const file = join(directory, relative)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, contents)
  return file
}

/**
 * Writes a scratch consumer project whose Oxlint configuration imports the built public Root entry.
 *
 * The fixture owns its manifest and source files, so Oxlint loads exactly the configuration and
 * project contents the test describes.
 */
export function createNativeProject(
  prefix: string,
  configSource: string,
  files: Record<string, string>,
  manifest: Record<string, unknown> = DEFAULT_MANIFEST,
): ReturnType<typeof scratchDirectory> {
  const project = scratchDirectory(prefix)
  const { directory } = project
  writeFileSync(join(directory, 'package.json'), JSON.stringify(manifest, null, 2))
  for (const [file, contents] of Object.entries(files)) {
    writeWorkspaceFile(directory, file, contents)
  }
  writeFileSync(join(directory, 'oxlint.config.mjs'), configSource)
  return project
}

/** Runs the real Oxlint binary with raw arguments for CLI, nested and editor scenarios. */
export function runNativeOxlint(
  directory: string,
  args: string[],
  cwd: string = directory,
  env?: NodeJS.ProcessEnv,
): OxlintProcessResult {
  const result = spawnSync(process.execPath, [OXLINT_BIN, ...args], {
    cwd,
    encoding: 'utf8',
    env: env ? { ...process.env, ...env } : process.env,
  })
  if (result.error) {
    throw result.error
  }
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  }
}

type LintResult = ReturnType<typeof normalizeOxlintReport> & { status: number | null }

/** Runs real Oxlint 1.98 over a native workspace and returns normalized diagnostics. */
export function lintNativeWorkspace(
  directory: string,
  args: string[],
  cwd: string = directory,
  env?: NodeJS.ProcessEnv,
): LintResult {
  const result = runNativeOxlint(directory, ['--format', 'json', ...args], cwd, env)
  if (result.status !== 0 && result.status !== 1) {
    throw new Error(`oxlint exited with ${result.status}: ${result.stderr}${result.stdout}`)
  }
  return {
    status: result.status,
    ...normalizeOxlintReport(parseOxlintReportJson(result.stdout, 'Oxlint'), cwd),
  }
}

/** Runs real Oxlint 1.98 over a native consumer project and returns normalized diagnostics. */
export function lintNativeProject(
  directory: string,
  patterns: string[] = ['src'],
  env?: NodeJS.ProcessEnv,
): LintResult {
  return lintNativeWorkspace(directory, ['--config', join(directory, 'oxlint.config.mjs'), ...patterns], directory, env)
}

export function ruleIdsFor(result: LintResult, file: string): string[] {
  return result.diagnostics.filter((item) => item.file === file).map((item) => item.ruleId)
}
