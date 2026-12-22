import { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  extractConfigLocation,
  findCallerConfigLocation,
  hasTypeAwareFlag,
  normalizeConfigLocation,
  selectTypeAware,
} from '../src/native/semantic'
import {
  lintNativeWorkspace,
  NATIVE_OXLINT_BIN,
  nativeBackendEnvironment,
  runNativeOxlint,
  PACKAGE_ENTRY_URL,
} from './helpers/native-oxlint'
import { scratchDirectory } from './helpers/oxlint-binary'

const { default: oxlint } = await import('../dist/index.mjs')

function rulesOf(config: {
  rules?: Record<string, unknown>
  overrides?: { rules?: Record<string, unknown> }[]
}): Record<string, unknown> {
  const rules: Record<string, unknown> = { ...config.rules }
  for (const override of config.overrides ?? []) {
    Object.assign(rules, override.rules ?? {})
  }
  return rules
}

function withWorkspace(run: (directory: string) => void): void {
  const { directory, remove } = scratchDirectory('lumirelle-type-aware-')
  try {
    run(directory)
  } finally {
    remove()
  }
}

function configFile(directory: string, relative = 'oxlint.config.ts'): string {
  const file = join(directory, relative)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, 'export default {}\n')
  return file
}

function writeWorkspaceFile(directory: string, relative: string, contents: string): void {
  const file = join(directory, relative)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, contents)
}

function factoryConfig(options: string, specifier = JSON.stringify(PACKAGE_ENTRY_URL)): string {
  return `import oxlint from ${specifier}
export default oxlint(${options})
`
}

const BARE_PACKAGE_SPECIFIER = JSON.stringify('@lumirelle/linter-config')

const THROW_SOURCE = "export function fail(): never {\n  throw 'bad'\n}\n"
const JS_THROW_SOURCE = "export function fail() {\n  throw 'bad'\n}\n"
const TS_REJECT_SOURCE =
  "export function reject(): Promise<never> {\n  return Promise.reject('bad')\n}\n"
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
  const packageDirectory = join(
    workspace,
    relativeRoot,
    'node_modules',
    '@lumirelle',
    'linter-config',
  )
  mkdirSync(join(packageDirectory, 'dist'), { recursive: true })
  const source = protocol
    ? readFileSync(BUILT_FACTORY, 'utf8').replaceAll(
        'lumirelle.linter-config.type-aware.v1',
        protocol,
      )
    : readFileSync(BUILT_FACTORY, 'utf8')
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
    `import factory from './dist/index.mjs'
import { appendFileSync } from 'node:fs'
function oxlint(...args) {
  appendFileSync(${JSON.stringify(traceFile)}, ${JSON.stringify(id)} + '\\n')
  return factory(...args)
}
export default oxlint
export { oxlint }
`,
  )

  const nodeModules = join(workspace, 'node_modules')
  for (const dependency of [
    ['@oxlint-flat-config', '@oxlint-flat-config'],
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
  childOptions: string | undefined = '{ typescript: true }',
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
  if (childOptions !== undefined) {
    writeWorkspaceFile(directory, 'child/oxlint.config.ts', factoryConfig(childOptions))
    writeWorkspaceFile(directory, 'child/src/throw.ts', THROW_SOURCE)
  }
  return { directory, remove }
}

describe('type-aware selection protocol', () => {
  it('selects only an exact --type-aware token before the first separator', () => {
    expect(hasTypeAwareFlag([])).toBe(false)
    expect(hasTypeAwareFlag(['--type-aware'])).toBe(true)
    expect(hasTypeAwareFlag(['--config', 'oxlint.config.ts', '--type-aware'])).toBe(true)
    expect(hasTypeAwareFlag(['--type-check'])).toBe(false)
    expect(hasTypeAwareFlag(['--type-aware=true'])).toBe(false)
    expect(hasTypeAwareFlag(['--', '--type-aware'])).toBe(false)
    expect(hasTypeAwareFlag(['--type-aware', '--', '--type-check'])).toBe(true)
  })

  it('normalizes separators, case and real paths for one location key', () => {
    withWorkspace(directory => {
      mkdirSync(join(directory, 'nested'))
      const file = configFile(directory)
      const normalized = normalizeConfigLocation(file)
      const variants = [
        join(directory, '.', 'oxlint.config.ts'),
        join(directory, 'nested', '..', 'oxlint.config.ts'),
      ]
      if (process.platform === 'win32') {
        variants.push(file.replaceAll('/', '\\'), file.toUpperCase())
      }
      for (const variant of variants) {
        expect(normalizeConfigLocation(variant)).toBe(normalized)
      }
      expect(normalized).not.toContain('\\')
    })
  })

  it('extracts a normalized location from cache-busted config file URLs', () => {
    withWorkspace(directory => {
      const file = configFile(directory)
      const scriptName = `${pathToFileURL(file).href}?cache=12345`
      expect(extractConfigLocation(scriptName)).toBe(normalizeConfigLocation(file))
      expect(extractConfigLocation('node:internal/modules/esm/loader')).toBeUndefined()
    })
  })

  it('prefers a config stack frame over helper imports', () => {
    withWorkspace(directory => {
      const root = configFile(directory)
      const child = configFile(directory, 'child/oxlint.config.ts')
      const wrapper = join(directory, 'wrapper.mjs')
      writeFileSync(
        wrapper,
        'export default function wrap(factory, options) { return factory(options) }\n',
      )
      const sites = [
        { scriptName: pathToFileURL(wrapper).href },
        { scriptName: `${pathToFileURL(child).href}?cache=7` },
        { scriptName: pathToFileURL(root).href },
      ]
      expect(findCallerConfigLocation(sites)).toBe(normalizeConfigLocation(child))
    })
  })

  it('overwrites explicit settings, evicts omissions and follows evaluated ancestors', () => {
    withWorkspace(directory => {
      const root = configFile(directory)
      const child = configFile(directory, 'child/oxlint.config.ts')

      expect(selectTypeAware(root, false, [])).toBe(false)
      expect(selectTypeAware(child, undefined, [])).toBe(false)

      expect(selectTypeAware(root, true, [])).toBe(true)
      expect(selectTypeAware(child, undefined, [])).toBe(true)

      expect(selectTypeAware(root, false, [])).toBe(false)
      expect(selectTypeAware(child, undefined, [])).toBe(false)

      expect(selectTypeAware(root, true, [])).toBe(true)
      expect(selectTypeAware(root, undefined, [])).toBe(false)
      expect(selectTypeAware(child, undefined, [])).toBe(false)
    })
  })

  it('lets the CLI override a disabled setting without changing the explicit value', () => {
    withWorkspace(directory => {
      const root = configFile(directory)
      expect(selectTypeAware(root, false, ['--type-aware'])).toBe(true)
      expect(selectTypeAware(root, false, ['--type-check'])).toBe(false)
      expect(selectTypeAware(root, false, ['--', '--type-aware'])).toBe(false)
      expect(selectTypeAware(root, false, ['--type-aware=false'])).toBe(false)
    })
  })

  it('invalidates missing or revised cached ancestors on lookup', () => {
    withWorkspace(directory => {
      const root = configFile(directory)
      const child = configFile(directory, 'child/oxlint.config.ts')

      expect(selectTypeAware(root, true, [])).toBe(true)
      expect(selectTypeAware(child, undefined, [])).toBe(true)

      writeFileSync(root, 'export default { options: { typeAware: false } }\n')
      expect(selectTypeAware(child, undefined, [])).toBe(false)

      expect(selectTypeAware(root, true, [])).toBe(true)
      expect(selectTypeAware(child, undefined, [])).toBe(true)

      rmSync(root)
      expect(selectTypeAware(child, undefined, [])).toBe(false)

      writeFileSync(root, 'export default {}\n')
      expect(selectTypeAware(child, undefined, [])).toBe(false)
      expect(selectTypeAware(root, true, [])).toBe(true)
      expect(selectTypeAware(child, undefined, [])).toBe(true)
    })
  })

  it('uses the nearest evaluated ancestor and keeps workspaces isolated', () => {
    withWorkspace(directory => {
      const root = configFile(directory)
      const middle = configFile(directory, 'packages/middle/oxlint.config.ts')
      const child = configFile(directory, 'packages/middle/child/oxlint.config.ts')

      expect(selectTypeAware(root, true, [])).toBe(true)
      expect(selectTypeAware(middle, false, [])).toBe(false)
      expect(selectTypeAware(child, undefined, [])).toBe(false)

      expect(selectTypeAware(middle, undefined, [])).toBe(true)
      expect(selectTypeAware(child, undefined, [])).toBe(true)

      const otherRoot = configFile(directory, 'other/oxlint.config.ts')
      const otherChild = configFile(directory, 'other/child/oxlint.config.ts')
      expect(selectTypeAware(otherRoot, false, [])).toBe(false)
      expect(selectTypeAware(otherChild, undefined, [])).toBe(false)
      expect(selectTypeAware(child, undefined, [])).toBe(true)
    })
  })
})

describe('type-aware rule selection', () => {
  it('selects conditional throw rules from explicit typeAware but never from typeCheck', async () => {
    const omitted = await oxlint({ typescript: true })
    expect(rulesOf(omitted)['no-throw-literal']).toBe('error')
    expect(rulesOf(omitted)['typescript/only-throw-error']).toBe('error')
    expect(omitted.options).toBeUndefined()

    const disabled = await oxlint({ typescript: true, typeAware: false, typeCheck: true })
    expect(rulesOf(disabled)['no-throw-literal']).toBe('error')
    expect(disabled.options).toEqual({ typeAware: false, typeCheck: true })

    const compilerOnly = await oxlint({ typescript: true, typeCheck: true })
    expect(rulesOf(compilerOnly)['no-throw-literal']).toBe('error')

    const enabled = await oxlint({ typescript: true, typeAware: true })
    expect(rulesOf(enabled)['no-throw-literal']).toBe('off')
    expect(rulesOf(enabled)['typescript/only-throw-error']).toBe('error')
    expect(enabled.options).toEqual({ typeAware: true })
  })

  it('uses the CLI flag only before the separator and preserves emitted defaults', async () => {
    const original = process.argv
    try {
      process.argv = [...original.slice(0, 2), '--type-aware']
      const enabled = await oxlint({ typescript: true, typeAware: false })
      expect(enabled.options).toEqual({ typeAware: false })
      expect(rulesOf(enabled)['no-throw-literal']).toBe('off')

      process.argv = [...original.slice(0, 2), '--type-check']
      const compilerOnly = await oxlint({ typescript: true, typeAware: false })
      expect(rulesOf(compilerOnly)['no-throw-literal']).toBe('error')

      process.argv = [...original.slice(0, 2), '--', '--type-aware']
      const afterSeparator = await oxlint({ typescript: true, typeAware: false })
      expect(rulesOf(afterSeparator)['no-throw-literal']).toBe('error')

      process.argv = [...original.slice(0, 2), '--type-aware']
      const override = await oxlint({ typescript: true, typeAware: true })
      expect(override.options).toEqual({ typeAware: true })
      expect(rulesOf(override)['no-throw-literal']).toBe('off')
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
      expect(result.diagnostics.map(item => [item.file, item.ruleId])).toEqual([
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
        expect(result.diagnostics.map(item => [item.file, item.ruleId])).toEqual([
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
      expect(forced.diagnostics.map(item => [item.file, item.ruleId])).toEqual([
        ['child/src/throw.ts', 'typescript/only-throw-error'],
        ['src/throw.ts', 'typescript/only-throw-error'],
      ])

      writeWorkspaceFile(project.directory, 'src/--type-aware/throw.ts', THROW_SOURCE)
      const separated = lintNativeWorkspace(project.directory, ['--', 'src/--type-aware'])
      expect(separated.diagnostics.map(item => item.ruleId)).toEqual(['no-throw-literal'])

      const explicit = lintNativeWorkspace(project.directory, [
        '-c',
        'oxlint.config.ts',
        '--type-aware',
        'src/throw.ts',
        'child/src/throw.ts',
      ])
      expect(explicit.diagnostics.map(item => item.ruleId)).toEqual([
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
      const explicit = lintNativeWorkspace(project.directory, [
        '-c',
        'oxlint.config.ts',
        'src',
        'child/src',
      ])
      expect(explicit.diagnostics.map(item => [item.file, item.ruleId])).toEqual([
        ['child/src/throw.ts', 'typescript/only-throw-error'],
        ['src/throw.ts', 'typescript/only-throw-error'],
      ])

      const childDirectory = join(project.directory, 'child')
      const independent = lintNativeWorkspace(childDirectory, ['src'], childDirectory)
      expect(independent.files).toBe(1)
      expect(independent.diagnostics.map(item => [item.file, item.ruleId])).toEqual([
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
      const project = createNestedWorkspace(
        '{ typescript: true }',
        `{ typescript: true, ${option}: ${value} }`,
      )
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
      expect(firstResult.diagnostics.map(item => item.ruleId)).toEqual([
        'typescript/only-throw-error',
      ])
      expect(secondResult.diagnostics.map(item => item.ruleId)).toEqual(['no-throw-literal'])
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
        `import oxlint from '@lumirelle/linter-config'
export default oxlint({ typescript: true, typeAware: true })
`,
      )
      writeWorkspaceFile(
        project.directory,
        'child/oxlint.config.ts',
        `import oxlint from '@lumirelle/linter-config'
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
            .filter(diagnostic => THROW_REJECTION_RULES.has(diagnostic.ruleId))
            .map(item => [item.file, item.ruleId]),
        ).toEqual([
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
        installFactoryCopy(
          project.directory,
          'child',
          'child-copy',
          '2.0.0',
          'lumirelle.linter-config.type-aware.v2',
        )
        writeWorkspaceFile(
          project.directory,
          'oxlint.config.ts',
          `import oxlint from '@lumirelle/linter-config'
export default oxlint({ typescript: true, typeAware: true })
`,
        )
        writeWorkspaceFile(
          project.directory,
          'child/oxlint.config.ts',
          `import oxlint from '@lumirelle/linter-config'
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
          result.diagnostics.map(item => [item.file, item.ruleId]),
          backend,
        ).toEqual([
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
  id?: number
  method?: string
  params?: {
    items?: unknown[]
    diagnostics?: LspDiagnostic[]
    uri?: string
  }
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
  const match = /^([^(]+)\((.*)\)$/u.exec(code)
  if (!match) {
    return code
  }
  const [, scope, rule] = match as unknown as [string, string, string]
  return scope === 'eslint' ? rule : `${scope}/${rule}`
}

function sameCodes(actual: string[], expected: string[]): boolean {
  return (
    actual.length === expected.length && expected.every((code, index) => actual[index] === code)
  )
}

/** Starts one real `oxlint --lsp` session and tracks published diagnostics per document URI. */
async function startLspSession(options: {
  cwd: string
  rootDirectory: string
  workspaceFolders?: LspWorkspaceFolder[]
  env?: NodeJS.ProcessEnv
}): Promise<LspSession> {
  const server = spawn(process.execPath, [NATIVE_OXLINT_BIN, '--lsp'], {
    cwd: options.cwd,
    env: options.env ? { ...process.env, ...options.env } : process.env,
  })
  const folders = options.workspaceFolders ?? [
    { directory: options.rootDirectory, name: 'workspace' },
  ]
  const diagnostics = new Map<string, string[]>()
  let buffer = Buffer.alloc(0)
  let stderr = ''
  let resolveInitialized: (() => void) | undefined
  const initialized = new Promise<void>(resolve => {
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

  server.stderr.on('data', data => {
    stderr += String(data)
  })
  server.stdout.on('data', data => {
    buffer = Buffer.concat([buffer, data])
    while (buffer.includes('\r\n\r\n')) {
      const index = buffer.indexOf('\r\n\r\n')
      const size = Number(/Content-Length: (\d+)/iu.exec(buffer.toString('ascii', 0, index))?.[1])
      if (buffer.length < index + 4 + size) {
        return
      }
      const message = JSON.parse(
        buffer.subarray(index + 4, index + 4 + size).toString(),
      ) as LspMessage
      buffer = buffer.subarray(index + 4 + size)
      if (message.method && message.id !== null && message.id !== undefined) {
        send({
          id: message.id,
          result:
            message.method === 'workspace/configuration'
              ? (message.params?.items ?? []).map(() => ({}))
              : null,
        })
      } else if (message.id === 1) {
        resolveInitialized?.()
      } else if (message.method === 'textDocument/publishDiagnostics') {
        const uri = message.params?.uri
        if (!uri) {
          continue
        }
        const codes = (message.params?.diagnostics ?? [])
          .map(item => lspRuleId(item.code))
          .toSorted()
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
    const current = diagnostics.get(uri)
    if (current && sameCodes(current, normalized)) {
      return
    }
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
      workspaceFolders: folders.map(folder => ({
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

const LSP_LIFECYCLE_CASES = [
  { cwd: 'inside', copies: false },
  { cwd: 'outside', copies: true },
] as const

describe.each(BACKENDS)('factory in Oxlint LSP lifecycle with %s backend', backend => {
  const env = nativeBackendEnvironment(backend)

  it.each(LSP_LIFECYCLE_CASES)(
    'reloads, replaces, deletes and recreates a root config from $cwd cwd (copies: $copies)',
    async ({ cwd, copies }) => {
      const workspace = createNestedWorkspace('{ typescript: true, typeAware: true }')
      const outside = scratchDirectory('lumirelle-lsp-cwd-')
      const configPath = join(workspace.directory, 'oxlint.config.ts')
      const samplePath = join(workspace.directory, 'child/src/throw.ts')
      const sampleUri = pathToFileURL(samplePath).href
      if (copies) {
        installFactoryCopy(workspace.directory, '', 'root-copy', '2.0.0')
        installFactoryCopy(workspace.directory, 'child', 'child-copy', '2.1.0')
        writeWorkspaceFile(
          workspace.directory,
          'oxlint.config.ts',
          factoryConfig('{ typescript: true, typeAware: true }', BARE_PACKAGE_SPECIFIER),
        )
        writeWorkspaceFile(
          workspace.directory,
          'child/oxlint.config.ts',
          factoryConfig('{ typescript: true }', BARE_PACKAGE_SPECIFIER),
        )
      }
      const configSource = (options: string): string =>
        copies ? factoryConfig(options, BARE_PACKAGE_SPECIFIER) : factoryConfig(options)
      const session = await startLspSession({
        cwd: cwd === 'inside' ? workspace.directory : outside.directory,
        rootDirectory: workspace.directory,
        env,
      })

      try {
        const initial = session.waitForDiagnostics(sampleUri, ['typescript/only-throw-error'])
        session.openDocument(sampleUri, THROW_SOURCE)
        await initial

        if (copies) {
          const trace = readFileSync(join(workspace.directory, 'trace.log'), 'utf8')
            .trim()
            .split('\n')
          expect(trace).toContain('root-copy')
          expect(trace).toContain('child-copy')
          expect(trace.indexOf('root-copy')).toBeLessThan(trace.indexOf('child-copy'))
        }

        const steps: { expected: string[]; type: number; write: () => string | null }[] = [
          {
            expected: ['no-throw-literal'],
            type: 2,
            write: () => configSource('{ typescript: true, typeAware: false }'),
          },
          {
            expected: ['typescript/only-throw-error'],
            type: 2,
            write: () => configSource('{ typescript: true, typeAware: true }'),
          },
          {
            expected: ['no-throw-literal'],
            type: 2,
            write: () => configSource('{ typescript: true }'),
          },
          {
            expected: ['no-throw-literal'],
            type: 2,
            write: () => 'export default { options: { typeAware: false } }\n',
          },
          {
            expected: ['no-throw-literal'],
            type: 3,
            write: () => null,
          },
          {
            expected: ['typescript/only-throw-error'],
            type: 1,
            write: () => configSource('{ typescript: true, typeAware: true }'),
          },
        ]
        for (const step of steps) {
          const next = session.waitForDiagnostics(sampleUri, step.expected)
          const contents = step.write()
          if (contents === null) {
            rmSync(configPath)
          } else {
            writeFileSync(configPath, contents)
          }
          session.changeWatchedFile(pathToFileURL(configPath).href, step.type)
          session.saveDocument(sampleUri, THROW_SOURCE)
          await next
        }
      } finally {
        await session.close()
        workspace.remove()
        outside.remove()
      }
    },
    40_000,
  )
})

describe.each(BACKENDS)('factory workspace isolation in Oxlint LSP with %s backend', backend => {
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
        expect(session.codes(uri), uri).toEqual([...codes])
      }
    } finally {
      await session.close()
      first.remove()
      second.remove()
      outside.remove()
    }
  }, 40_000)
})
