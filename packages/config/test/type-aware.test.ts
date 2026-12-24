import { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { OxlintConfig } from 'oxlint'
import { describe, expect, it } from 'vitest'
import { isJsonObject, parseJsonChecked } from '../../../scripts/json'
import { OXLINT_BIN } from '../../../scripts/tooling'
import { oxlint } from '../src'
import { effectiveRules } from './helpers/effective-config'
import {
  lintNativeWorkspace,
  nativeBackendEnvironment,
  runNativeOxlint,
  PACKAGE_ENTRY_URL,
  writeWorkspaceFile,
} from './helpers/native-oxlint'
import { scratchDirectory } from './helpers/oxlint-binary'

const SOURCE_SPECIFIER = JSON.stringify(new URL('../src/index.ts', import.meta.url).href)

async function withWorkspace(run: (directory: string) => Promise<void> | void): Promise<void> {
  const { directory, remove } = scratchDirectory('lumirelle-type-aware-')
  try {
    await run(directory)
  } finally {
    remove()
  }
}

interface ConfigModule {
  default: OxlintConfig | PromiseLike<OxlintConfig>
}

function isConfigModule(value: unknown): value is ConfigModule {
  return typeof value === 'object' && value !== null && 'default' in value
}

async function importConfig(file: string, specifier: string = pathToFileURL(file).href): Promise<OxlintConfig> {
  const module: unknown = await import(/* @vite-ignore */ `${specifier}?cache=${randomUUID()}`)
  if (!isConfigModule(module)) {
    throw new Error(`Configuration module "${file}" has no default export.`)
  }
  const config = await module.default
  return config
}

function factoryConfig(options: string, specifier = JSON.stringify(PACKAGE_ENTRY_URL)): string {
  return `import { oxlint } from ${specifier}
export default oxlint(${options})
`
}

function writeFactoryConfig(directory: string, relative: string, options: string): string {
  const file = join(directory, relative)
  writeWorkspaceFile(directory, relative, factoryConfig(options, SOURCE_SPECIFIER))
  return file
}

function typeAwareRule(config: OxlintConfig, file = 'src/throw.ts'): unknown {
  return effectiveRules(config, file)['no-throw-literal']
}

const BARE_PACKAGE_SPECIFIER = JSON.stringify('@lumirelle/linter-config')

const THROW_SOURCE = "export function fail(): never {\n  throw 'bad'\n}\n"
const JS_THROW_SOURCE = "export function fail() {\n  throw 'bad'\n}\n"
const TS_REJECT_SOURCE = "export function reject(): Promise<never> {\n  return Promise.reject('bad')\n}\n"
const JS_REJECT_SOURCE = "export function reject() {\n  return Promise.reject('bad')\n}\n"
const BACKENDS = ['tsrs', 'oxlint-tsgolint'] as const
const THROW_REJECTION_RULES = new Set([
  'no-throw-literal',
  'prefer-promise-reject-errors',
  'typescript/only-throw-error',
  'typescript/prefer-promise-reject-errors',
])

const PACKAGE_ROOT = fileURLToPath(new URL('../', import.meta.url))
const BUILT_FACTORY = fileURLToPath(new URL(PACKAGE_ENTRY_URL))

function installFactoryCopy(
  workspace: string,
  relativeRoot: string,
  id: string,
  version: string,
  protocol?: string,
): void {
  const packageDirectory = join(workspace, relativeRoot, 'node_modules', '@lumirelle', 'linter-config')
  mkdirSync(join(packageDirectory, 'dist'), { recursive: true })
  const factory = readFileSync(BUILT_FACTORY, 'utf8')
  const source =
    protocol == null || protocol === ''
      ? factory
      : factory.replaceAll('lumirelle.linter-config.type-aware.v1', protocol)
  writeFileSync(join(packageDirectory, 'dist', 'index.mjs'), source)
  writeFileSync(
    join(packageDirectory, 'package.json'),
    JSON.stringify({
      name: '@lumirelle/linter-config',
      version,
      type: 'module',
      exports: { '.': './index.mjs' },
    }),
  )
  const traceFile = join(workspace, 'trace.log')
  writeFileSync(
    join(packageDirectory, 'index.mjs'),
    `import { oxlint as factory } from './dist/index.mjs'
import { appendFileSync } from 'node:fs'
function oxlint(...args) {
  appendFileSync(${JSON.stringify(traceFile)}, ${JSON.stringify(id)} + '\\n')
  return factory(...args)
}
export { oxlint }
`,
  )

  const nodeModules = join(workspace, 'node_modules')
  for (const dependency of [
    ['@oxlint-flat-config', '@oxlint-flat-config'],
    ['oxfmt', 'oxfmt'],
    ['oxlint-flat-config', 'oxlint-flat-config'],
  ] as const) {
    const link = join(nodeModules, dependency[1])
    if (!existsSync(link)) {
      mkdirSync(dirname(link), { recursive: true })
      const target = join(PACKAGE_ROOT, 'node_modules', dependency[0])
      symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir')
    }
  }
}

function createNestedWorkspace(
  rootOptions: string,
  childOptions = '{ typescript: true }',
): { directory: string; remove: () => void } {
  const { directory, remove } = scratchDirectory('lumirelle-coordination-')
  writeWorkspaceFile(directory, 'package.json', JSON.stringify({ type: 'module' }))
  writeWorkspaceFile(
    directory,
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
      },
    }),
  )
  writeWorkspaceFile(directory, 'src/throw.ts', THROW_SOURCE)
  writeWorkspaceFile(directory, 'oxlint.config.ts', factoryConfig(rootOptions))
  writeWorkspaceFile(directory, 'child/oxlint.config.ts', factoryConfig(childOptions))
  writeWorkspaceFile(directory, 'child/src/throw.ts', THROW_SOURCE)
  return { directory, remove }
}

function configPathVariants(real: string, alias: string, root: string): string[] {
  symlinkSync(real, alias, process.platform === 'win32' ? 'junction' : 'dir')
  const variants = [root, join(alias, 'oxlint.config.mjs'), join(real, 'nested', '..', 'oxlint.config.mjs')]
  if (process.platform === 'win32') {
    variants.push(root.replaceAll('/', '\\').toUpperCase())
  }
  return variants
}

describe('type-aware selection protocol', () => {
  it('rewrites and evicts ancestor settings shared by nested configs', async () => {
    await withWorkspace(async (directory) => {
      const root = writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true, typeAware: false }')
      const child = writeFactoryConfig(directory, 'child/oxlint.config.mjs', '{ typescript: true }')

      expect(typeAwareRule(await importConfig(root))).toBe('error')
      expect(typeAwareRule(await importConfig(child))).toBe('error')

      writeWorkspaceFile(
        directory,
        'oxlint.config.mjs',
        factoryConfig('{ typescript: true, typeAware: true }', SOURCE_SPECIFIER),
      )
      expect(typeAwareRule(await importConfig(root))).toBe('off')
      expect(typeAwareRule(await importConfig(child))).toBe('off')

      writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true, typeAware: false }')
      expect(typeAwareRule(await importConfig(root))).toBe('error')
      expect(typeAwareRule(await importConfig(child))).toBe('error')

      writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true, typeAware: true }')
      expect(typeAwareRule(await importConfig(root))).toBe('off')
      expect(typeAwareRule(await importConfig(child))).toBe('off')

      writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true }')
      expect(typeAwareRule(await importConfig(root))).toBe('error')
      expect(typeAwareRule(await importConfig(child))).toBe('error')
    })
  })

  it('keys the shared registry by normalized config location', async () => {
    await withWorkspace(async (directory) => {
      const real = join(directory, 'real')
      mkdirSync(join(real, 'nested'), { recursive: true })
      const root = writeFactoryConfig(real, 'oxlint.config.mjs', '{ typescript: true, typeAware: true }')
      const child = writeFactoryConfig(real, 'child/oxlint.config.mjs', '{ typescript: true }')
      const alias = join(directory, 'alias')
      const variants = configPathVariants(real, alias, root)
      for (const [index, variant] of variants.entries()) {
        // Each root import updates the shared state read by the next child import.
        // oxlint-disable-next-line no-await-in-loop
        const config = await importConfig(root, pathToFileURL(variant).href)
        expect(typeAwareRule(config), `variant ${index}`).toBe('off')
        // oxlint-disable-next-line no-await-in-loop
        expect(typeAwareRule(await importConfig(child)), `variant ${index}`).toBe('off')
      }
    })
  })

  it('prefers the calling configuration frame over a helper module', async () => {
    await withWorkspace(async (directory) => {
      writeWorkspaceFile(
        directory,
        'shared/helper.mjs',
        `import { oxlint } from ${SOURCE_SPECIFIER}

export function createConfig() {
  return oxlint({ typescript: true, typeAware: true })
}
`,
      )
      writeWorkspaceFile(
        directory,
        'oxlint.config.mjs',
        `import { createConfig } from './shared/helper.mjs'

export default createConfig()
`,
      )
      const child = writeFactoryConfig(directory, 'child/oxlint.config.mjs', '{ typescript: true }')

      const rootConfig = await importConfig(join(directory, 'oxlint.config.mjs'))
      expect(typeAwareRule(rootConfig)).toBe('off')
      expect(typeAwareRule(await importConfig(child))).toBe('off')
    })
  })

  it('discards missing or revised cached ancestors when a nested config evaluates', async () => {
    await withWorkspace(async (directory) => {
      const root = writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true, typeAware: true }')
      const child = writeFactoryConfig(directory, 'child/oxlint.config.mjs', '{ typescript: true }')

      expect(typeAwareRule(await importConfig(root))).toBe('off')
      expect(typeAwareRule(await importConfig(child))).toBe('off')

      writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true, typeAware: false }')
      expect(typeAwareRule(await importConfig(child))).toBe('error')

      expect(typeAwareRule(await importConfig(root))).toBe('error')
      expect(typeAwareRule(await importConfig(child))).toBe('error')

      writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true, typeAware: true }')
      expect(typeAwareRule(await importConfig(root))).toBe('off')
      expect(typeAwareRule(await importConfig(child))).toBe('off')

      rmSync(root)
      expect(typeAwareRule(await importConfig(child))).toBe('error')

      writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true }')
      expect(typeAwareRule(await importConfig(root))).toBe('error')
      expect(typeAwareRule(await importConfig(child))).toBe('error')
      writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true, typeAware: true }')
      expect(typeAwareRule(await importConfig(root))).toBe('off')
      expect(typeAwareRule(await importConfig(child))).toBe('off')
    })
  })

  it('uses the nearest evaluated ancestor and keeps workspaces isolated', async () => {
    await withWorkspace(async (directory) => {
      const root = writeFactoryConfig(directory, 'oxlint.config.mjs', '{ typescript: true, typeAware: true }')
      const middle = writeFactoryConfig(
        directory,
        'packages/middle/oxlint.config.mjs',
        '{ typescript: true, typeAware: false }',
      )
      const child = writeFactoryConfig(directory, 'packages/middle/child/oxlint.config.mjs', '{ typescript: true }')

      expect(typeAwareRule(await importConfig(root))).toBe('off')
      expect(typeAwareRule(await importConfig(child))).toBe('off')
      expect(typeAwareRule(await importConfig(middle))).toBe('error')
      expect(typeAwareRule(await importConfig(child))).toBe('error')

      writeFactoryConfig(directory, 'packages/middle/oxlint.config.mjs', '{ typescript: true }')
      expect(typeAwareRule(await importConfig(middle))).toBe('off')
      expect(typeAwareRule(await importConfig(child))).toBe('off')

      const otherRoot = writeFactoryConfig(
        directory,
        'other/oxlint.config.mjs',
        '{ typescript: true, typeAware: false }',
      )
      const otherChild = writeFactoryConfig(directory, 'other/child/oxlint.config.mjs', '{ typescript: true }')
      expect(typeAwareRule(await importConfig(otherRoot))).toBe('error')
      expect(typeAwareRule(await importConfig(otherChild))).toBe('error')
      expect(typeAwareRule(await importConfig(child))).toBe('off')
    })
  })
})

describe('type-aware rule selection', () => {
  it('selects conditional throw rules from explicit typeAware but never from typeCheck', async () => {
    const omitted = await oxlint({ typescript: true })
    expect(typeAwareRule(omitted)).toBe('error')
    expect(effectiveRules(omitted, 'src/throw.ts')['typescript/only-throw-error']).toBe('error')
    expect(omitted.options).toBeUndefined()

    const disabled = await oxlint({ typescript: true, typeAware: false, typeCheck: true })
    expect(typeAwareRule(disabled)).toBe('error')
    expect(disabled.options).toStrictEqual({ typeAware: false, typeCheck: true })

    const compilerOnly = await oxlint({ typescript: true, typeCheck: true })
    expect(typeAwareRule(compilerOnly)).toBe('error')

    const enabled = await oxlint({ typescript: true, typeAware: true })
    expect(typeAwareRule(enabled)).toBe('off')
    expect(effectiveRules(enabled, 'src/throw.ts')['typescript/only-throw-error']).toBe('error')
    expect(enabled.options).toStrictEqual({ typeAware: true })
  })

  it('lets an exact --type-aware token before -- override a disabled setting without changing emitted defaults', async () => {
    const original = process.argv
    const cases: [string[], 'error' | 'off'][] = [
      [[], 'error'],
      [['--type-aware'], 'off'],
      [['--config', 'oxlint.config.ts', '--type-aware'], 'off'],
      [['--type-check'], 'error'],
      [['--type-aware=true'], 'error'],
      [['--', '--type-aware'], 'error'],
      [['--type-aware', '--', '--type-check'], 'off'],
      [['--type-check', '--', '--type-aware'], 'error'],
    ]
    try {
      for (const [args, expected] of cases) {
        process.argv = [...original.slice(0, 2), ...args]
        // Finish reading process.argv before the next case replaces it.
        // oxlint-disable-next-line no-await-in-loop
        const config = await oxlint({ typescript: true, typeAware: false })
        expect(typeAwareRule(config), args.join(' ')).toBe(expected)
        expect(config.options, args.join(' ')).toStrictEqual({ typeAware: false })
      }

      process.argv = [...original.slice(0, 2), '--type-aware']
      const override = await oxlint({ typescript: true, typeAware: true })
      expect(override.options).toStrictEqual({ typeAware: true })
      expect(typeAwareRule(override)).toBe('off')
    } finally {
      process.argv = original
    }
  })
})

describe('factory in real Oxlint CLI scenarios', () => {
  it('shares the root setting with nested configs and excludes inherited options', () => {
    const enabled = createNestedWorkspace('{ typescript: true, typeAware: true }')
    try {
      const result = lintNativeWorkspace(enabled.directory, ['src', 'child/src'])
      expect(result.status).toBe(1)
      expect(result.files).toBe(2)
      expect(result.diagnostics.map((item) => [item.file, item.ruleId])).toStrictEqual([
        ['child/src/throw.ts', 'typescript/only-throw-error'],
        ['src/throw.ts', 'typescript/only-throw-error'],
      ])
    } finally {
      enabled.remove()
    }

    for (const options of ['{ typescript: true, typeAware: false }', '{ typescript: true }']) {
      const disabled = createNestedWorkspace(options)
      try {
        const result = lintNativeWorkspace(disabled.directory, ['src', 'child/src'])
        expect(result.status).toBe(1)
        expect(result.diagnostics.map((item) => [item.file, item.ruleId])).toStrictEqual([
          ['child/src/throw.ts', 'no-throw-literal'],
          ['src/throw.ts', 'no-throw-literal'],
        ])
      } finally {
        disabled.remove()
      }
    }
  })

  it('honors --type-aware only before -- and never mutates emitted defaults', () => {
    const project = createNestedWorkspace('{ typescript: true, typeAware: false }')
    try {
      const forced = lintNativeWorkspace(project.directory, ['--type-aware', 'src', 'child/src'])
      expect(forced.diagnostics.map((item) => [item.file, item.ruleId])).toStrictEqual([
        ['child/src/throw.ts', 'typescript/only-throw-error'],
        ['src/throw.ts', 'typescript/only-throw-error'],
      ])

      writeWorkspaceFile(project.directory, 'src/--type-aware/throw.ts', THROW_SOURCE)
      const separated = lintNativeWorkspace(project.directory, ['--', 'src/--type-aware'])
      expect(separated.diagnostics.map((item) => item.ruleId)).toStrictEqual(['no-throw-literal'])

      const explicit = lintNativeWorkspace(project.directory, [
        '-c',
        'oxlint.config.ts',
        '--type-aware',
        'src/throw.ts',
        'child/src/throw.ts',
      ])
      expect(explicit.diagnostics.map((item) => item.ruleId)).toStrictEqual([
        'typescript/only-throw-error',
        'typescript/only-throw-error',
      ])
    } finally {
      project.remove()
    }
  })

  it('uses explicit -c without nested discovery and runs a child independently', () => {
    const project = createNestedWorkspace('{ typescript: true, typeAware: true }')
    try {
      const explicit = lintNativeWorkspace(project.directory, ['-c', 'oxlint.config.ts', 'src', 'child/src'])
      expect(explicit.diagnostics.map((item) => [item.file, item.ruleId])).toStrictEqual([
        ['child/src/throw.ts', 'typescript/only-throw-error'],
        ['src/throw.ts', 'typescript/only-throw-error'],
      ])

      const childDirectory = join(project.directory, 'child')
      const independent = lintNativeWorkspace(childDirectory, ['src'], childDirectory)
      expect(independent.files).toBe(1)
      expect(independent.diagnostics.map((item) => [item.file, item.ruleId])).toStrictEqual([
        ['src/throw.ts', 'no-throw-literal'],
      ])
    } finally {
      project.remove()
    }
  })

  it('rejects each root-only option in a nested config including explicit false', () => {
    const cases = [
      ['typeAware', 'true'],
      ['typeAware', 'false'],
      ['typeCheck', 'true'],
      ['typeCheck', 'false'],
    ] as const
    for (const [option, value] of cases) {
      const project = createNestedWorkspace('{ typescript: true }', `{ typescript: true, ${option}: ${value} }`)
      try {
        const result = runNativeOxlint(project.directory, ['src', 'child/src'])
        expect(result.status).toBe(1)
        const output = `${result.stdout}${result.stderr}`
        expect(output).toContain(`options.${option}`)
        expect(output).toContain('only supported in the root config')
      } finally {
        project.remove()
      }
    }
  })

  it('keeps sibling workspaces isolated in separate CLI runs', () => {
    const first = createNestedWorkspace('{ typescript: true, typeAware: true }')
    const second = createNestedWorkspace('{ typescript: true, typeAware: false }')
    try {
      const firstResult = lintNativeWorkspace(first.directory, ['src'])
      const secondResult = lintNativeWorkspace(second.directory, ['src'])
      expect(firstResult.diagnostics.map((item) => item.ruleId)).toStrictEqual(['typescript/only-throw-error'])
      expect(secondResult.diagnostics.map((item) => item.ruleId)).toStrictEqual(['no-throw-literal'])
    } finally {
      first.remove()
      second.remove()
    }
  })

  it('shares the registry across separate compatible package copies', () => {
    const project = createNestedWorkspace('', '{ typescript: true }')
    try {
      installFactoryCopy(project.directory, '', 'root-copy', '2.0.0')
      installFactoryCopy(project.directory, 'child', 'child-copy', '2.1.0')
      writeWorkspaceFile(
        project.directory,
        'tsconfig.json',
        JSON.stringify({
          compilerOptions: {
            strict: true,
            target: 'ES2022',
            module: 'NodeNext',
            moduleResolution: 'NodeNext',
            allowJs: true,
            noEmit: true,
            lib: ['ES2022', 'DOM'],
          },
        }),
      )
      writeWorkspaceFile(
        project.directory,
        'oxlint.config.ts',
        `import { oxlint } from '@lumirelle/linter-config'
export default oxlint({ typescript: true, typeAware: true })
`,
      )
      writeWorkspaceFile(
        project.directory,
        'child/oxlint.config.ts',
        `import { oxlint } from '@lumirelle/linter-config'
export default oxlint({ typescript: true })
`,
      )
      writeWorkspaceFile(project.directory, 'src/throw.js', JS_THROW_SOURCE)
      writeWorkspaceFile(project.directory, 'src/reject.js', JS_REJECT_SOURCE)
      writeWorkspaceFile(project.directory, 'src/reject.ts', TS_REJECT_SOURCE)
      writeWorkspaceFile(project.directory, 'child/src/throw.js', JS_THROW_SOURCE)
      writeWorkspaceFile(project.directory, 'child/src/reject.js', JS_REJECT_SOURCE)
      writeWorkspaceFile(project.directory, 'child/src/reject.ts', TS_REJECT_SOURCE)

      for (const backend of BACKENDS) {
        const result = lintNativeWorkspace(
          project.directory,
          ['src', 'child/src'],
          project.directory,
          nativeBackendEnvironment(backend),
        )
        expect(result.files).toBe(8)
        expect(
          result.diagnostics
            .filter((diagnostic) => THROW_REJECTION_RULES.has(diagnostic.ruleId))
            .map((item) => [item.file, item.ruleId]),
        ).toStrictEqual([
          ['child/src/reject.js', 'typescript/prefer-promise-reject-errors'],
          ['child/src/reject.ts', 'typescript/prefer-promise-reject-errors'],
          ['child/src/throw.js', 'typescript/only-throw-error'],
          ['child/src/throw.ts', 'typescript/only-throw-error'],
          ['src/reject.js', 'typescript/prefer-promise-reject-errors'],
          ['src/reject.ts', 'typescript/prefer-promise-reject-errors'],
          ['src/throw.js', 'typescript/only-throw-error'],
          ['src/throw.ts', 'typescript/only-throw-error'],
        ])
      }
      const trace = readFileSync(join(project.directory, 'trace.log'), 'utf8').trim().split('\n')
      expect(trace).toContain('root-copy')
      expect(trace).toContain('child-copy')
      // The root copy must be evaluated before the child copy so the shared registry is populated.
      expect(trace.indexOf('root-copy')).toBeLessThan(trace.indexOf('child-copy'))
    } finally {
      project.remove()
    }
  })

  it('does not share state across incompatible registry protocols with either backend', () => {
    for (const backend of BACKENDS) {
      const project = createNestedWorkspace('', '{ typescript: true }')
      try {
        installFactoryCopy(project.directory, '', 'root-copy', '2.0.0')
        installFactoryCopy(project.directory, 'child', 'child-copy', '2.0.0', 'lumirelle.linter-config.type-aware.v2')
        writeWorkspaceFile(
          project.directory,
          'oxlint.config.ts',
          `import { oxlint } from '@lumirelle/linter-config'
export default oxlint({ typescript: true, typeAware: true })
`,
        )
        writeWorkspaceFile(
          project.directory,
          'child/oxlint.config.ts',
          `import { oxlint } from '@lumirelle/linter-config'
export default oxlint({ typescript: true })
`,
        )

        const result = lintNativeWorkspace(
          project.directory,
          ['child/src'],
          project.directory,
          nativeBackendEnvironment(backend),
        )
        expect(
          result.diagnostics.map((item) => [item.file, item.ruleId]),
          backend,
        ).toStrictEqual([
          ['child/src/throw.ts', 'no-throw-literal'],
          ['child/src/throw.ts', 'typescript/only-throw-error'],
        ])
      } finally {
        project.remove()
      }
    }
  })
})

interface LspDiagnostic {
  code?: unknown
  message?: string
}

interface LspMessage {
  id?: number | null
  method?: string
  params?: {
    items?: unknown[]
    diagnostics?: LspDiagnostic[]
    uri?: string
  }
}

function isLspMessage(value: unknown): value is LspMessage {
  return isJsonObject(value)
}

interface LspWorkspaceFolder {
  directory: string
  name: string
}

interface LspSession {
  openDocument: (uri: string, text: string) => void
  saveDocument: (uri: string, text: string) => void
  changeWatchedFile: (uri: string, type: number) => void
  waitForDiagnostics: (uri: string, expected: string[]) => Promise<void>
  codes: (uri: string) => string[] | undefined
  close: () => Promise<void>
}

function lspRuleId(code: unknown): string {
  if (typeof code !== 'string') {
    return String(code)
  }
  const { scope, rule } = /^(?<scope>[^(]+)\((?<rule>.*)\)$/u.exec(code)?.groups ?? {}
  if (scope === undefined || rule === undefined) {
    return code
  }
  return scope === 'eslint' ? rule : `${scope}/${rule}`
}

function sameCodes(actual: string[], expected: string[]): boolean {
  return actual.length === expected.length && expected.every((code, index) => actual[index] === code)
}

/** Starts one real `oxlint --lsp` session and tracks published diagnostics per document URI. */
async function startLspSession(options: {
  cwd: string
  rootDirectory: string
  workspaceFolders?: LspWorkspaceFolder[]
  env?: NodeJS.ProcessEnv
}): Promise<LspSession> {
  const server = spawn(process.execPath, [OXLINT_BIN, '--lsp'], {
    cwd: options.cwd,
    env: options.env ? { ...process.env, ...options.env } : process.env,
  })
  const folders = options.workspaceFolders ?? [{ directory: options.rootDirectory, name: 'workspace' }]
  const diagnostics = new Map<string, string[]>()
  let buffer = Buffer.alloc(0)
  let stderr = ''
  let resolveInitialized: (() => void) | undefined
  const initialized = new Promise<void>((resolve) => {
    resolveInitialized = resolve
  })
  const waiters = new Set<{
    uri: string
    expected: string[]
    resolve: () => void
    reject: (error: Error) => void
    timer: ReturnType<typeof setTimeout>
  }>()

  const send = (message: Record<string, unknown>): void => {
    const body = JSON.stringify({ jsonrpc: '2.0', ...message })
    server.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`)
  }

  server.stderr.on('data', (data) => {
    stderr += String(data)
  })
  server.stdout.on('data', (data) => {
    buffer = Buffer.concat([buffer, data])
    while (buffer.includes('\r\n\r\n')) {
      const index = buffer.indexOf('\r\n\r\n')
      const headers = buffer.toString('ascii', 0, index)
      const size = Number(/Content-Length: (?<size>\d+)/iu.exec(headers)?.groups?.size)
      if (buffer.length < index + 4 + size) {
        return
      }
      const message = parseJsonChecked(buffer.subarray(index + 4, index + 4 + size).toString(), isLspMessage)
      buffer = buffer.subarray(index + 4 + size)
      if (message.method != null && message.method !== '' && message.id != null) {
        send({
          id: message.id,
          result: message.method === 'workspace/configuration' ? (message.params?.items ?? []).map(() => ({})) : null,
        })
      } else if (message.id === 1) {
        resolveInitialized?.()
      } else if (message.method === 'textDocument/publishDiagnostics') {
        const uri = message.params?.uri
        if (uri == null || uri === '') {
          continue
        }
        const codes = (message.params?.diagnostics ?? []).map((item) => lspRuleId(item.code)).toSorted()
        diagnostics.set(uri, codes)
        for (const waiter of waiters) {
          if (waiter.uri === uri && sameCodes(codes, waiter.expected)) {
            clearTimeout(waiter.timer)
            waiters.delete(waiter)
            waiter.resolve()
          }
        }
      }
    }
  })

  const waitForDiagnostics = async (uri: string, expected: string[]): Promise<void> => {
    const normalized = expected.toSorted()
    return new Promise((resolve, reject) => {
      const waiter = {
        uri,
        expected: normalized,
        resolve,
        reject,
        timer: setTimeout(() => {
          waiters.delete(waiter)
          reject(
            new Error(
              `Timed out waiting for [${normalized.join(', ')}] in ${uri}; last was [${(diagnostics.get(uri) ?? []).join(', ')}]. ${stderr}`,
            ),
          )
        }, 10_000),
      }
      waiters.add(waiter)
    })
  }

  send({
    id: 1,
    method: 'initialize',
    params: {
      processId: process.pid,
      rootUri: pathToFileURL(options.rootDirectory).href,
      workspaceFolders: folders.map((folder) => ({
        uri: pathToFileURL(folder.directory).href,
        name: folder.name,
      })),
      capabilities: {
        workspace: {
          workspaceFolders: true,
          didChangeWatchedFiles: { dynamicRegistration: true },
        },
      },
    },
  })
  await initialized
  send({ method: 'initialized', params: {} })

  return {
    openDocument(uri, text) {
      send({
        method: 'textDocument/didOpen',
        params: { textDocument: { uri, languageId: 'typescript', version: 1, text } },
      })
    },
    saveDocument(uri, text) {
      send({
        method: 'textDocument/didSave',
        params: { textDocument: { uri }, text },
      })
    },
    changeWatchedFile(uri, type) {
      send({
        method: 'workspace/didChangeWatchedFiles',
        params: { changes: [{ uri, type }] },
      })
    },
    waitForDiagnostics,
    codes(uri) {
      return diagnostics.get(uri)
    },
    async close() {
      for (const waiter of waiters) {
        clearTimeout(waiter.timer)
      }
      waiters.clear()
      const closed = once(server, 'close')
      server.kill()
      await closed
    },
  }
}

describe.each(BACKENDS)('factory in Oxlint LSP lifecycle with %s backend', (backend) => {
  const env = nativeBackendEnvironment(backend)

  async function exerciseLifecycle(directory: string, cwd: string, specifier?: string) {
    const configPath = join(directory, 'oxlint.config.ts')
    const samplePath = join(directory, 'child/src/throw.ts')
    const sampleUri = pathToFileURL(samplePath).href
    const configSource = (options: string) => factoryConfig(options, specifier)
    const session = await startLspSession({ cwd, rootDirectory: directory, env })

    try {
      const initial = session.waitForDiagnostics(sampleUri, ['typescript/only-throw-error'])
      session.openDocument(sampleUri, THROW_SOURCE)
      await initial

      const enable = {
        expected: ['typescript/only-throw-error'],
        type: 2,
        write: () => configSource('{ typescript: true, typeAware: true }'),
      }
      const steps: { expected: string[]; type: number; write: () => string | null }[] = [
        {
          expected: ['no-throw-literal'],
          type: 2,
          write: () => configSource('{ typescript: true, typeAware: false }'),
        },
        enable,
        {
          expected: ['no-throw-literal'],
          type: 2,
          write: () => configSource('{ typescript: true }'),
        },
        enable,
        {
          expected: ['no-throw-literal'],
          type: 2,
          write: () => 'export default { options: { typeAware: false } }\n',
        },
        enable,
        {
          expected: ['no-throw-literal'],
          type: 3,
          write: () => null,
        },
        { ...enable, type: 1 },
      ]
      for (const step of steps) {
        const contents = step.write()
        if (contents === null) {
          rmSync(configPath)
        } else {
          writeFileSync(configPath, contents)
        }
        const next = session.waitForDiagnostics(sampleUri, step.expected)
        session.changeWatchedFile(pathToFileURL(configPath).href, step.type)
        session.saveDocument(sampleUri, THROW_SOURCE)
        // Wait for this revision's diagnostics before changing the watched file again.
        // oxlint-disable-next-line no-await-in-loop
        await next
      }
      return session.codes(sampleUri)
    } finally {
      await session.close()
    }
  }

  it('reloads, replaces, deletes and recreates the root config from inside the workspace', async () => {
    const workspace = createNestedWorkspace('{ typescript: true, typeAware: true }')
    try {
      const codes = await exerciseLifecycle(workspace.directory, workspace.directory)
      expect(codes).toStrictEqual(['typescript/only-throw-error'])
    } finally {
      workspace.remove()
    }
  }, 40_000)

  it('loads the root copy before the child copy and reloads from outside the workspace', async () => {
    const workspace = createNestedWorkspace('{ typescript: true, typeAware: true }')
    const outside = scratchDirectory('lumirelle-lsp-cwd-')
    try {
      const { directory } = workspace
      installFactoryCopy(directory, '', 'root-copy', '2.0.0')
      installFactoryCopy(directory, 'child', 'child-copy', '2.1.0')
      writeWorkspaceFile(
        directory,
        'oxlint.config.ts',
        factoryConfig('{ typescript: true, typeAware: true }', BARE_PACKAGE_SPECIFIER),
      )
      writeWorkspaceFile(
        directory,
        'child/oxlint.config.ts',
        factoryConfig('{ typescript: true }', BARE_PACKAGE_SPECIFIER),
      )
      const codes = await exerciseLifecycle(directory, outside.directory, BARE_PACKAGE_SPECIFIER)
      expect(codes).toStrictEqual(['typescript/only-throw-error'])
      const trace = readFileSync(join(directory, 'trace.log'), 'utf8').trim().split('\n')
      expect(trace).toContain('root-copy')
      expect(trace).toContain('child-copy')
      expect(trace.indexOf('root-copy')).toBeLessThan(trace.indexOf('child-copy'))
    } finally {
      workspace.remove()
      outside.remove()
    }
  }, 40_000)
})

describe.each(BACKENDS)('factory workspace isolation in Oxlint LSP with %s backend', (backend) => {
  const env = nativeBackendEnvironment(backend)

  it('keeps workspace settings and nested registry state isolated', async () => {
    const first = createNestedWorkspace('{ typescript: true, typeAware: true }')
    const second = createNestedWorkspace('{ typescript: true, typeAware: false }')
    const outside = scratchDirectory('lumirelle-lsp-workspaces-')
    const firstRootUri = pathToFileURL(join(first.directory, 'src/throw.ts')).href
    const firstChildUri = pathToFileURL(join(first.directory, 'child/src/throw.ts')).href
    const secondRootUri = pathToFileURL(join(second.directory, 'src/throw.ts')).href
    const secondChildUri = pathToFileURL(join(second.directory, 'child/src/throw.ts')).href
    const session = await startLspSession({
      cwd: outside.directory,
      rootDirectory: first.directory,
      workspaceFolders: [
        { directory: first.directory, name: 'first' },
        { directory: second.directory, name: 'second' },
      ],
      env,
    })

    try {
      const expected = [
        [firstRootUri, ['typescript/only-throw-error']],
        [firstChildUri, ['typescript/only-throw-error']],
        [secondRootUri, ['no-throw-literal']],
        [secondChildUri, ['no-throw-literal']],
      ] as const
      const pending = expected.map(async ([uri, codes]) => {
        await session.waitForDiagnostics(uri, [...codes])
      })
      for (const [uri] of expected) {
        session.openDocument(uri, THROW_SOURCE)
      }
      await Promise.all(pending)
      for (const [uri, codes] of expected) {
        expect(session.codes(uri), uri).toStrictEqual([...codes])
      }
    } finally {
      await session.close()
      first.remove()
      second.remove()
      outside.remove()
    }
  }, 40_000)
})
