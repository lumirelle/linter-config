import type { OxlintConfig } from 'oxlint'
import type { Rules } from '../src/native'
import type { NativeBackend } from './helpers/native-oxlint'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { minimatch } from 'minimatch'
import { describe, expect, it } from 'vitest'
import { conditions, rules as inventory } from '../src/native/rules'
import {
  createNativeProject,
  lintNativeProject,
  lintNativeWorkspace,
  nativeBackendEnvironment,
  STAGED_FACTORY_URL,
} from './helpers/native-oxlint'
import { scratchDirectory } from './helpers/oxlint-binary'

const { default: oxlint } = await import('../dist/native.mjs')

const BACKENDS: readonly NativeBackend[] = ['tsrs', 'oxlint-tsgolint']

const TSCONFIG = JSON.stringify(
  {
    compilerOptions: {
      strict: true,
      target: 'ES2022',
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      noEmit: true,
      allowJs: true,
      lib: ['ES2022', 'DOM'],
    },
    include: ['src'],
  },
  null,
  2,
)

const TYPESCRIPT_MANIFEST = {
  name: 'semantic-consumer',
  private: true,
  type: 'module',
  devDependencies: { typescript: '*' },
}

const JAVASCRIPT_MANIFEST = { name: 'semantic-consumer', private: true, type: 'module' }

const TS_THROW = "export function fail(): never {\n  throw 'bad'\n}\n"
const TS_REJECT = "export function reject(): Promise<never> {\n  return Promise.reject('bad')\n}\n"
const TS_CLEAN = "export function clean(): Error {\n  return new Error('good')\n}\n"

const JS_THROW = "export function fail() {\n  throw 'bad'\n}\n"
const JS_REJECT = "export function reject() {\n  return Promise.reject('bad')\n}\n"
const JS_CLEAN = "export function clean() {\n  return new Error('good')\n}\n"

const THROW_REJECTION_RULES = new Set([
  'no-throw-literal',
  'prefer-promise-reject-errors',
  'typescript/only-throw-error',
  'typescript/prefer-promise-reject-errors',
])

function configSourceExpression(expression: string): string {
  return `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint(${expression})
`
}

function configSource(options: Record<string, unknown>): string {
  return configSourceExpression(JSON.stringify(options))
}

function writeWorkspaceFile(directory: string, relative: string, contents: string): string {
  const file = join(directory, relative)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, contents)
  return file
}

function createNestedSemanticWorkspace(options: string): { directory: string; remove: () => void } {
  const { directory, remove } = scratchDirectory('lumirelle-semantic-nested-')
  writeWorkspaceFile(directory, 'package.json', JSON.stringify(TYPESCRIPT_MANIFEST))
  writeWorkspaceFile(directory, 'tsconfig.json', TSCONFIG)
  writeWorkspaceFile(directory, 'oxlint.config.ts', configSourceExpression(options))
  writeWorkspaceFile(
    directory,
    'child/oxlint.config.ts',
    configSourceExpression('{ typescript: true }'),
  )
  for (const root of ['', 'child/']) {
    writeWorkspaceFile(directory, `${root}src/throw.js`, JS_THROW)
    writeWorkspaceFile(directory, `${root}src/reject.js`, JS_REJECT)
    writeWorkspaceFile(directory, `${root}src/throw.ts`, TS_THROW)
    writeWorkspaceFile(directory, `${root}src/reject.ts`, TS_REJECT)
  }
  return { directory, remove }
}

function ruleIdsFor(
  result: { diagnostics: Array<{ file: string; ruleId: string }> },
  file: string,
  rules: ReadonlySet<string> = THROW_REJECTION_RULES,
): string[] {
  return result.diagnostics
    .filter(diagnostic => diagnostic.file === file && rules.has(diagnostic.ruleId))
    .map(diagnostic => diagnostic.ruleId)
}

function effectiveRules(config: OxlintConfig, file: string): Rules {
  const rules: Rules = { ...config.rules }
  for (const override of config.overrides ?? []) {
    const included = (override.files ?? ['**/*']).some(pattern =>
      minimatch(file, pattern, { dot: true }),
    )
    const excluded = (override.excludeFiles ?? []).some(pattern =>
      minimatch(file, pattern, { dot: true }),
    )
    if (included && !excluded) {
      Object.assign(rules, override.rules ?? {})
    }
  }
  return rules
}

interface ConditionalReplacementFixture {
  name: string
  offRule: string
  onRule: string
  bad: string
  good: string
}

const TYPESCRIPT_REPLACEMENT_FIXTURES: readonly ConditionalReplacementFixture[] = [
  {
    name: 'implied-eval',
    offRule: 'no-implied-eval',
    onRule: 'typescript/no-implied-eval',
    bad: "export function implied(): number {\n  return setTimeout('void 0', 0)\n}\n",
    good: 'export function implied(): number {\n  return setTimeout(() => undefined, 0)\n}\n',
  },
  {
    name: 'throw-literal',
    offRule: 'no-throw-literal',
    onRule: 'typescript/only-throw-error',
    bad: TS_THROW,
    good: "export function fail(): never {\n  throw new Error('bad')\n}\n",
  },
  {
    name: 'reject-errors',
    offRule: 'prefer-promise-reject-errors',
    onRule: 'typescript/prefer-promise-reject-errors',
    bad: TS_REJECT,
    good: "export function reject(): Promise<never> {\n  return Promise.reject(new Error('bad'))\n}\n",
  },
  {
    name: 'require-await',
    offRule: 'require-await',
    onRule: 'typescript/require-await',
    bad: 'export async function noAwait(): Promise<number> {\n  return 1\n}\n',
    good: 'export async function doesAwait(): Promise<number> {\n  const value = await Promise.resolve(1)\n  return value\n}\n',
  },
  {
    name: 'await-thenable',
    offRule: 'unicorn/no-unnecessary-await',
    onRule: 'typescript/await-thenable',
    bad: 'export async function awaitsValue(): Promise<number> {\n  const value = await 1\n  return value\n}\n',
    good: 'export async function awaitsPromise(): Promise<number> {\n  const value = await Promise.resolve(1)\n  return value\n}\n',
  },
  {
    name: 'starts-ends-with',
    offRule: 'unicorn/prefer-string-starts-ends-with',
    onRule: 'typescript/prefer-string-starts-ends-with',
    bad: 'export function startsWithRegex(value: string): boolean {\n  return /^ab/.test(value)\n}\n',
    good: "export function startsWithMethod(value: string): boolean {\n  return value.startsWith('ab')\n}\n",
  },
  {
    name: 'includes',
    offRule: 'unicorn/prefer-includes',
    onRule: 'typescript/prefer-includes',
    bad: "export function includesIndex(value: string): boolean {\n  return value.indexOf('cd') !== -1\n}\n",
    good: "export function includesMethod(value: string): boolean {\n  return value.includes('cd')\n}\n",
  },
]

describe('approved conditional rule selection', () => {
  it('matches the single rule inventory exactly when semantic selection changes', async () => {
    const jsOff = await oxlint({ typescript: false, node: false, typeAware: false })
    expect(effectiveRules(jsOff, 'src/app.cjs')).toEqual({
      ...inventory.javascript,
      ...conditions.javascript.typeAware.off,
    })

    const jsOn = await oxlint({ typescript: false, node: false, typeAware: true })
    expect(effectiveRules(jsOn, 'src/app.cjs')).toEqual({
      ...inventory.javascript,
      ...conditions.javascript.typeAware.on,
    })
    expect(effectiveRules(jsOn, 'src/app.ts')).toEqual({
      ...inventory.javascript,
      ...conditions.javascript.typeAware.on,
    })

    const tsOff = await oxlint({ typescript: true, node: false, typeAware: false })
    expect(effectiveRules(tsOff, 'src/app.cts')).toEqual({
      ...inventory.typescript,
      ...conditions.typescript.typeAware.off,
    })

    const tsOn = await oxlint({ typescript: true, node: false, typeAware: true })
    expect(effectiveRules(tsOn, 'src/app.cts')).toEqual({
      ...inventory.typescript,
      ...conditions.typescript.typeAware.on,
    })
  })
})

describe.each(BACKENDS)('conditional replacements with the %s backend', backend => {
  it('reports exactly one JavaScript throw or rejection rule when semantic selection is off', () => {
    const fixture = createNativeProject(
      'lumirelle-semantic-js-off-',
      configSource({ typescript: false, node: false, typeAware: false }),
      {
        'src/throw.js': JS_THROW,
        'src/reject.js': JS_REJECT,
        'src/clean.js': JS_CLEAN,
        'tsconfig.json': TSCONFIG,
      },
      JAVASCRIPT_MANIFEST,
    )
    try {
      const result = lintNativeProject(
        fixture.directory,
        ['src'],
        nativeBackendEnvironment(backend),
      )
      expect(result.status).toBe(1)
      expect(ruleIdsFor(result, 'src/throw.js')).toEqual(['no-throw-literal'])
      expect(ruleIdsFor(result, 'src/reject.js')).toEqual(['prefer-promise-reject-errors'])
      expect(ruleIdsFor(result, 'src/clean.js')).toEqual([])
    } finally {
      fixture.remove()
    }
  })

  it('reports exactly one JavaScript throw or rejection rule when semantic selection is on', () => {
    const fixture = createNativeProject(
      'lumirelle-semantic-js-on-',
      configSource({ typescript: false, node: false, typeAware: true }),
      {
        'src/throw.js': JS_THROW,
        'src/reject.js': JS_REJECT,
        'src/clean.js': JS_CLEAN,
        'tsconfig.json': TSCONFIG,
      },
      JAVASCRIPT_MANIFEST,
    )
    try {
      const result = lintNativeProject(
        fixture.directory,
        ['src'],
        nativeBackendEnvironment(backend),
      )
      expect(result.status).toBe(1)
      expect(ruleIdsFor(result, 'src/throw.js')).toEqual(['typescript/only-throw-error'])
      expect(ruleIdsFor(result, 'src/reject.js')).toEqual([
        'typescript/prefer-promise-reject-errors',
      ])
      expect(ruleIdsFor(result, 'src/clean.js')).toEqual([])
    } finally {
      fixture.remove()
    }
  })

  it('reports exactly one TypeScript throw or rejection rule when semantic selection is off', () => {
    const fixture = createNativeProject(
      'lumirelle-semantic-ts-off-',
      configSource({ typescript: true, node: false, typeAware: false }),
      {
        'src/throw.ts': TS_THROW,
        'src/reject.ts': TS_REJECT,
        'src/clean.ts': TS_CLEAN,
        'tsconfig.json': TSCONFIG,
      },
      TYPESCRIPT_MANIFEST,
    )
    try {
      const result = lintNativeProject(
        fixture.directory,
        ['src'],
        nativeBackendEnvironment(backend),
      )
      expect(result.status).toBe(1)
      expect(ruleIdsFor(result, 'src/throw.ts')).toEqual(['no-throw-literal'])
      expect(ruleIdsFor(result, 'src/reject.ts')).toEqual(['prefer-promise-reject-errors'])
      expect(ruleIdsFor(result, 'src/clean.ts')).toEqual([])
    } finally {
      fixture.remove()
    }
  })

  it('reports exactly one TypeScript throw or rejection rule when semantic selection is on', () => {
    const fixture = createNativeProject(
      'lumirelle-semantic-ts-on-',
      configSource({ typescript: true, node: false, typeAware: true }),
      {
        'src/throw.ts': TS_THROW,
        'src/reject.ts': TS_REJECT,
        'src/clean.ts': TS_CLEAN,
        'tsconfig.json': TSCONFIG,
      },
      TYPESCRIPT_MANIFEST,
    )
    try {
      const result = lintNativeProject(
        fixture.directory,
        ['src'],
        nativeBackendEnvironment(backend),
      )
      expect(result.status).toBe(1)
      expect(ruleIdsFor(result, 'src/throw.ts')).toEqual(['typescript/only-throw-error'])
      expect(ruleIdsFor(result, 'src/reject.ts')).toEqual([
        'typescript/prefer-promise-reject-errors',
      ])
      expect(ruleIdsFor(result, 'src/clean.ts')).toEqual([])
    } finally {
      fixture.remove()
    }
  })

  it('replaces all seven TypeScript fallbacks and preserves their negative fixtures', () => {
    const files: Record<string, string> = { 'tsconfig.json': TSCONFIG }
    for (const fixture of TYPESCRIPT_REPLACEMENT_FIXTURES) {
      files[`src/bad-${fixture.name}.ts`] = fixture.bad
      files[`src/good-${fixture.name}.ts`] = fixture.good
    }

    const run = (typeAware: boolean) => {
      const fixture = createNativeProject(
        `lumirelle-semantic-fallbacks-${typeAware ? 'on' : 'off'}-`,
        configSource({ typescript: true, node: false, typeAware }),
        files,
        TYPESCRIPT_MANIFEST,
      )
      try {
        return lintNativeProject(fixture.directory, ['src'], nativeBackendEnvironment(backend))
      } finally {
        fixture.remove()
      }
    }

    const off = run(false)
    expect(off.status).toBe(1)
    for (const fixture of TYPESCRIPT_REPLACEMENT_FIXTURES) {
      const pair = new Set([fixture.offRule, fixture.onRule])
      expect(ruleIdsFor(off, `src/bad-${fixture.name}.ts`, pair), fixture.name).toEqual([
        fixture.offRule,
      ])
      expect(ruleIdsFor(off, `src/good-${fixture.name}.ts`, pair), fixture.name).toEqual([])
    }

    const on = run(true)
    expect(on.status).toBe(1)
    for (const fixture of TYPESCRIPT_REPLACEMENT_FIXTURES) {
      const pair = new Set([fixture.offRule, fixture.onRule])
      expect(ruleIdsFor(on, `src/bad-${fixture.name}.ts`, pair), fixture.name).toEqual([
        fixture.onRule,
      ])
      expect(ruleIdsFor(on, `src/good-${fixture.name}.ts`, pair), fixture.name).toEqual([])
    }
  })

  it('selects nested JavaScript and TypeScript replacements across CLI states', () => {
    for (const [options, expected] of [
      ['{ typescript: true }', 'off'],
      ['{ typescript: true, typeAware: false }', 'off'],
      ['{ typescript: true, typeAware: true }', 'on'],
    ] as const) {
      const workspace = createNestedSemanticWorkspace(options)
      try {
        const result = lintNativeWorkspace(
          workspace.directory,
          ['src', 'child/src'],
          workspace.directory,
          nativeBackendEnvironment(backend),
        )
        expect(result.status).toBe(1)
        expect(result.files).toBe(8)
        const throwRule = expected === 'on' ? 'typescript/only-throw-error' : 'no-throw-literal'
        const rejectRule =
          expected === 'on'
            ? 'typescript/prefer-promise-reject-errors'
            : 'prefer-promise-reject-errors'
        for (const root of ['src', 'child/src']) {
          for (const extension of ['js', 'ts']) {
            expect(ruleIdsFor(result, `${root}/throw.${extension}`), options).toEqual([throwRule])
            expect(ruleIdsFor(result, `${root}/reject.${extension}`), options).toEqual([rejectRule])
          }
        }
      } finally {
        workspace.remove()
      }
    }

    const workspace = createNestedSemanticWorkspace('{ typescript: true, typeAware: false }')
    try {
      const forced = lintNativeWorkspace(
        workspace.directory,
        ['--type-aware', 'src', 'child/src'],
        workspace.directory,
        nativeBackendEnvironment(backend),
      )
      for (const file of [
        'src/throw.js',
        'src/throw.ts',
        'child/src/throw.js',
        'child/src/throw.ts',
      ]) {
        expect(ruleIdsFor(forced, file), file).toEqual(['typescript/only-throw-error'])
      }
      for (const file of [
        'src/reject.js',
        'src/reject.ts',
        'child/src/reject.js',
        'child/src/reject.ts',
      ]) {
        expect(ruleIdsFor(forced, file), file).toEqual(['typescript/prefer-promise-reject-errors'])
      }

      const explicit = lintNativeWorkspace(
        workspace.directory,
        ['-c', 'oxlint.config.ts', '--type-aware', 'src', 'child/src'],
        workspace.directory,
        nativeBackendEnvironment(backend),
      )
      expect(ruleIdsFor(explicit, 'src/throw.js')).toEqual(['typescript/only-throw-error'])
      expect(ruleIdsFor(explicit, 'child/src/reject.ts')).toEqual([
        'typescript/prefer-promise-reject-errors',
      ])

      writeWorkspaceFile(workspace.directory, 'src/--type-aware/throw.js', JS_THROW)
      const separated = lintNativeWorkspace(
        workspace.directory,
        ['--', 'src/--type-aware'],
        workspace.directory,
        nativeBackendEnvironment(backend),
      )
      expect(separated.files).toBe(1)
      expect(ruleIdsFor(separated, 'src/--type-aware/throw.js')).toEqual(['no-throw-literal'])

      const childDirectory = join(workspace.directory, 'child')
      const independent = lintNativeWorkspace(
        childDirectory,
        ['src'],
        childDirectory,
        nativeBackendEnvironment(backend),
      )
      expect(independent.files).toBe(4)
      expect(ruleIdsFor(independent, 'src/throw.js')).toEqual(['no-throw-literal'])
      expect(ruleIdsFor(independent, 'src/reject.ts')).toEqual(['prefer-promise-reject-errors'])
    } finally {
      workspace.remove()
    }
  })
})
