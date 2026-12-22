import type { OxlintConfig } from 'oxlint'
import type { Rules } from '../src/native'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { minimatch } from 'minimatch'
import { describe, expect, it } from 'vitest'
import { conditions, rules as inventory } from '../src/native/rules'
import {
  TYPESCRIPT_ESM_ONLY,
  TYPESCRIPT_RULES,
  TYPESCRIPT_TYPE_AWARE,
} from '../src/native/rules/typescript'
import {
  createNativeProject,
  lintNativeProject,
  runNativeOxlint,
  STAGED_FACTORY_URL,
} from './helpers/native-oxlint'

const { default: oxlint } = await import('../dist/native.mjs')

const TEST_EXCEPTION: Rules = { 'max-nested-callbacks': 'off' }
const NODE_RULES = Object.assign({}, inventory.node) as unknown as Rules
const NODE_COMMONJS_RULES = Object.assign({}, conditions.node.commonjsOnly) as unknown as Rules

function matches(pattern: string, file: string): boolean {
  return minimatch(file, pattern, { dot: true })
}

/** Effective rules for one file after applying every matching resolved override in order. */
function effectiveRules(config: OxlintConfig, file: string): Rules {
  const rules: Rules = { ...config.rules }
  for (const override of config.overrides ?? []) {
    const included = (override.files ?? ['**/*']).some(pattern => matches(pattern, file))
    const excluded = (override.excludeFiles ?? []).some(pattern => matches(pattern, file))
    if (included && !excluded) {
      Object.assign(rules, override.rules ?? {})
    }
  }
  return rules
}

/** Resolves a staged factory config from a scratch consumer project with its own manifest. */
async function resolveConfig(
  options: Record<string, unknown>,
  manifest: Record<string, unknown>,
): Promise<OxlintConfig> {
  const fixture = createNativeProject(
    'lumirelle-native-ts-config-',
    `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}
export default oxlint(${JSON.stringify(options)})
`,
    {},
    manifest,
  )
  try {
    const configPath = `${fixture.directory}/oxlint.config.mjs`
    const script = `const module = await import(${JSON.stringify(pathToFileURL(configPath).href)})
const config = await module.default
process.stdout.write(JSON.stringify(config))
`
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval', script], {
      cwd: fixture.directory,
      encoding: 'utf8',
    })
    if (result.status !== 0) {
      throw new Error(`Resolving the fixture configuration failed: ${result.stderr}`)
    }
    return JSON.parse(result.stdout) as OxlintConfig
  } finally {
    fixture.remove()
  }
}

const TYPESCRIPT_MODULE_RULES: Rules = { ...TYPESCRIPT_RULES, ...TYPESCRIPT_TYPE_AWARE.off }

const TYPESCRIPT_ESM_RULES: Rules = {
  ...TYPESCRIPT_MODULE_RULES,
  ...TYPESCRIPT_ESM_ONLY,
}

describe('typescript rule inventory', () => {
  it('carries all 410 approved selections across every nonempty TypeScript plugin', () => {
    expect(Object.keys(TYPESCRIPT_RULES)).toHaveLength(410)
    const plugins = new Set(
      Object.keys(TYPESCRIPT_RULES).map(rule =>
        rule.includes('/') ? rule.slice(0, rule.indexOf('/')) : 'eslint',
      ),
    )
    expect([...plugins].sort()).toEqual([
      'eslint',
      'import',
      'jsdoc',
      'oxc',
      'promise',
      'typescript',
      'unicorn',
    ])

    expect(TYPESCRIPT_RULES['typescript/no-redeclare']).toEqual([
      'error',
      { builtinGlobals: false },
    ])
    expect(TYPESCRIPT_RULES['typescript/no-misused-promises']).toEqual([
      'error',
      { checksVoidReturn: false },
    ])
    expect(TYPESCRIPT_RULES['typescript/strict-boolean-expressions']).toEqual([
      'error',
      { allowNullableBoolean: true, allowNullableObject: true },
    ])
    expect(TYPESCRIPT_TYPE_AWARE.off).toMatchObject({
      'no-implied-eval': 'error',
      'no-throw-literal': 'error',
      'prefer-promise-reject-errors': 'error',
      'require-await': 'error',
      'unicorn/no-unnecessary-await': 'error',
      'unicorn/prefer-string-starts-ends-with': 'error',
      'unicorn/prefer-includes': 'error',
    })
    expect(TYPESCRIPT_TYPE_AWARE.on).toMatchObject({
      'no-implied-eval': 'off',
      'no-throw-literal': 'off',
      'prefer-promise-reject-errors': 'off',
      'require-await': 'off',
      'unicorn/no-unnecessary-await': 'off',
      'unicorn/prefer-string-starts-ends-with': 'off',
      'unicorn/prefer-includes': 'off',
    })
    expect(TYPESCRIPT_ESM_ONLY).toEqual({
      'unicorn/prefer-module': 'error',
      'typescript/no-require-imports': 'error',
    })

    for (const semanticRule of [
      'typescript/no-floating-promises',
      'typescript/only-throw-error',
      'typescript/prefer-promise-reject-errors',
      'typescript/require-await',
      'typescript/strict-boolean-expressions',
    ]) {
      expect(TYPESCRIPT_RULES[semanticRule]).toBeDefined()
    }
  })

  it('applies the exact reviewed TypeScript inventory on typed files when type-aware is off', async () => {
    const config = await oxlint({ typescript: true })

    for (const file of [
      'src/index.ts',
      'src/component.tsx',
      'src/module.mts',
      'src/types.d.ts',
      'src/component.svelte',
      'src/page.astro',
      'components/Card.vue',
      'scripts/config.ts',
    ]) {
      expect(effectiveRules(config, file)).toEqual(
        file.endsWith('.vue') || file.endsWith('.svelte') || file.endsWith('.astro')
          ? { ...TYPESCRIPT_MODULE_RULES, ...NODE_RULES }
          : { ...TYPESCRIPT_ESM_RULES, ...NODE_RULES },
      )
    }

    expect(effectiveRules(config, 'src/module.cts')).toEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
    expect(effectiveRules(config, 'src/sample.test.ts')).toEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
      ...TEST_EXCEPTION,
      ...inventory.vitest,
    })
    expect(effectiveRules(config, 'src/__tests__/sample.ts')).toEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
      ...TEST_EXCEPTION,
      ...inventory.vitest,
    })
  })

  it('keeps semantic declarations and retires nonsemantic fallbacks when type-aware is on', async () => {
    const config = await oxlint({ typescript: true, typeAware: true })

    const rules = effectiveRules(config, 'src/index.ts')
    expect(rules).toEqual({
      ...TYPESCRIPT_RULES,
      ...TYPESCRIPT_TYPE_AWARE.on,
      ...TYPESCRIPT_ESM_ONLY,
      ...NODE_RULES,
    })
    expect(rules['typescript/only-throw-error']).toBe('error')
    expect(rules['typescript/no-floating-promises']).toBe('error')
    expect(rules['typescript/strict-boolean-expressions']).toEqual([
      'error',
      { allowNullableBoolean: true, allowNullableObject: true },
    ])
    expect(rules['no-throw-literal']).toBe('off')
    expect(rules['unicorn/prefer-includes']).toBe('off')
  })

  it('selects ESM-only TypeScript rules from the manifest type and typed extensions', async () => {
    const commonjs = await resolveConfig(
      { typescript: true },
      { name: 'commonjs-fixture', type: 'commonjs', devDependencies: { typescript: '*' } },
    )
    expect(effectiveRules(commonjs, 'src/ambiguous.ts')).toEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
    expect(effectiveRules(commonjs, 'src/component.tsx')).toEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
    expect(effectiveRules(commonjs, 'src/commonjs.cts')).toEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
    expect(effectiveRules(commonjs, 'src/esm.mts')).toEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })

    const esm = await resolveConfig(
      { typescript: true },
      { name: 'esm-fixture', type: 'module', devDependencies: { typescript: '*' } },
    )
    expect(effectiveRules(esm, 'src/ambiguous.ts')).toEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })
    expect(effectiveRules(esm, 'src/component.tsx')).toEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })
    expect(effectiveRules(esm, 'src/esm.mts')).toEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })
    expect(effectiveRules(esm, 'src/commonjs.cts')).toEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
  })

  it('detects both TypeScript signals and honors explicit enable and disable toggles', async () => {
    for (const signal of ['typescript', '@typescript/native-preview']) {
      const config = await resolveConfig(
        {},
        { name: 'signal-fixture', type: 'module', devDependencies: { [signal]: '*' } },
      )
      expect(effectiveRules(config, 'src/index.ts')).toEqual({
        ...TYPESCRIPT_ESM_RULES,
        ...NODE_RULES,
      })
    }

    const forced = await resolveConfig({ typescript: true }, { name: 'forced', type: 'module' })
    expect(effectiveRules(forced, 'src/index.ts')).toEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })

    const disabled = await resolveConfig(
      { typescript: false },
      { name: 'disabled', type: 'module', devDependencies: { typescript: '*' } },
    )
    const rules = effectiveRules(disabled, 'src/index.ts')
    expect(rules['typescript/no-explicit-any']).toBeUndefined()
    expect(rules['no-throw-literal']).toBe('error')
  })

  it('keeps semantic declarations and applies the overridesTypeAware precedence hook', async () => {
    const config = await oxlint({ typescript: true })
    expect(effectiveRules(config, 'src/index.ts')).toMatchObject({
      'typescript/no-floating-promises': 'error',
      'typescript/only-throw-error': 'error',
      'typescript/prefer-promise-reject-errors': 'error',
      'typescript/require-await': 'error',
      'typescript/strict-boolean-expressions': [
        'error',
        { allowNullableBoolean: true, allowNullableObject: true },
      ],
      'typescript/no-misused-promises': ['error', { checksVoidReturn: false }],
    })

    const layered = await oxlint({
      overrides: { typescript: { 'typescript/no-floating-promises': 'error' } },
      typescript: {
        overrides: { 'typescript/no-floating-promises': 'off' },
        overridesTypeAware: { 'typescript/no-floating-promises': 'warn' },
      },
    })
    expect(effectiveRules(layered, 'src/index.ts')['typescript/no-floating-promises']).toBe('warn')

    const appended = await oxlint(
      {
        typescript: {
          overridesTypeAware: { 'typescript/no-floating-promises': 'warn' },
        },
      },
      {
        files: ['src/**/*.ts'],
        rules: { 'typescript/no-floating-promises': 'off' },
      },
    )
    expect(effectiveRules(appended, 'src/index.ts')['typescript/no-floating-promises']).toBe('off')
  })

  it('keeps JavaScript overrides isolated from TypeScript and falls back to JavaScript when disabled', async () => {
    const isolated = await oxlint({
      javascript: { overrides: { 'no-debugger': 'off' } },
      typescript: {
        overrides: { 'no-debugger': 'warn', 'typescript/no-explicit-any': 'warn' },
      },
    })
    expect(effectiveRules(isolated, 'src/index.ts')['no-debugger']).toBe('warn')
    expect(effectiveRules(isolated, 'src/index.js')['no-debugger']).toBe('off')
    expect(effectiveRules(isolated, 'src/index.js')['typescript/no-explicit-any']).toBeUndefined()

    const isolatedReverse = await oxlint({
      javascript: { overrides: { 'no-alert': 'error' } },
      typescript: { overrides: { 'no-alert': 'off' } },
    })
    expect(effectiveRules(isolatedReverse, 'src/index.js')['no-alert']).toBe('error')
    expect(effectiveRules(isolatedReverse, 'src/index.ts')['no-alert']).toBe('off')

    const fallback = await oxlint({
      typescript: false,
      javascript: { overrides: { 'no-debugger': 'error' } },
    })
    expect(effectiveRules(fallback, 'src/index.ts')['no-debugger']).toBe('error')
    expect(effectiveRules(fallback, 'src/index.ts')['typescript/no-explicit-any']).toBeUndefined()
    expect(effectiveRules(fallback, 'src/component.tsx')['no-debugger']).toBe('error')
    expect(effectiveRules(fallback, 'components/Card.vue')['no-debugger']).toBe('error')
  })

  it('reports TypeScript baseline diagnostics instead of JavaScript fallback when detected', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ts-detected-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  typescript: {
    overrides: { 'typescript/no-explicit-any': 'error' },
  },
})
`,
      {
        'src/typed.ts': 'export const value: any = 1\n',
      },
    )
    try {
      const result = lintNativeProject(fixture.directory)
      expect(result.status).toBe(1)
      expect(result.diagnostics.map(item => [item.file, item.ruleId])).toContainEqual([
        'src/typed.ts',
        'typescript/no-explicit-any',
      ])
    } finally {
      fixture.remove()
    }
  })
})

function ruleIdsFor(
  result: { diagnostics: Array<{ file: string; ruleId: string }> },
  file: string,
): string[] {
  return result.diagnostics.filter(item => item.file === file).map(item => item.ruleId)
}

describe('typescript diagnostics in real Oxlint 1.98 fixtures', () => {
  it('reports positive and negative fixtures for every nonempty TypeScript plugin', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ts-plugins-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint()
`,
      {
        'src/clean.ts': 'export const cleanValue = 1\n',
        'src/eslint.ts': 'debugger\n',
        'src/import.ts':
          "import dep from './dep'\nconst before = dep\nimport other from './dep'\nexport const value = before + other\n",
        'src/dep.ts': 'export default 1\n',
        'src/jsdoc.ts': '/**\n * @bogus tag\n */\nexport const value = 1\n',
        'src/oxc.ts': 'export const enum Mode { On = 1 }\n',
        'src/promise.ts':
          'export const pending = new Promise((reject, resolve) => {\n  resolve(1)\n})\n',
        'src/typescript.ts': 'export const value: any = 1\n',
        'src/component.tsx':
          'export const value: any = 1\nexport default function Component() { return <div /> }\n',
        'src/unicorn.ts': "export const found = 'abcdef'.indexOf('cd') !== -1\n",
      },
      {
        name: 'plugin-fixture',
        private: true,
        type: 'module',
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory)
      expect(result.status).toBe(1)
      expect(result.files).toBe(10)

      expect(ruleIdsFor(result, 'src/clean.ts')).toEqual([])
      expect(ruleIdsFor(result, 'src/eslint.ts')).toContain('no-debugger')
      expect(ruleIdsFor(result, 'src/import.ts')).toContain('import/first')
      expect(ruleIdsFor(result, 'src/jsdoc.ts')).toContain('jsdoc/check-tag-names')
      expect(ruleIdsFor(result, 'src/oxc.ts')).toContain('oxc/no-const-enum')
      expect(ruleIdsFor(result, 'src/promise.ts')).toContain('promise/param-names')
      expect(ruleIdsFor(result, 'src/typescript.ts')).toContain('typescript/no-explicit-any')
      expect(ruleIdsFor(result, 'src/component.tsx')).toContain('typescript/no-explicit-any')
      expect(ruleIdsFor(result, 'src/unicorn.ts')).toContain('unicorn/prefer-includes')
    } finally {
      fixture.remove()
    }
  })

  it('reports conditional ES module rules for typed extensions and the manifest type', () => {
    const requireSource = "const fs = require('node:fs')\nmodule.exports = { fs }\ndebugger\n"
    const esm = createNativeProject(
      'lumirelle-native-ts-esm-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint()
`,
      {
        'src/module.ts': requireSource,
        'src/module.cts': requireSource,
        'src/module.mts': requireSource,
        'src/component.tsx': requireSource,
      },
      { name: 'esm-fixture', private: true, type: 'module', devDependencies: { typescript: '*' } },
    )
    try {
      const result = lintNativeProject(esm.directory)
      for (const file of [
        'src/module.ts',
        'src/module.cts',
        'src/module.mts',
        'src/component.tsx',
      ]) {
        expect(ruleIdsFor(result, file)).toContain('no-debugger')
      }
      for (const file of ['src/module.ts', 'src/module.mts', 'src/component.tsx']) {
        expect(ruleIdsFor(result, file)).toContain('typescript/no-require-imports')
        expect(ruleIdsFor(result, file)).toContain('unicorn/prefer-module')
      }
      expect(ruleIdsFor(result, 'src/module.cts')).not.toContain('typescript/no-require-imports')
      expect(ruleIdsFor(result, 'src/module.cts')).not.toContain('unicorn/prefer-module')
    } finally {
      esm.remove()
    }

    const commonjs = createNativeProject(
      'lumirelle-native-ts-commonjs-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint()
`,
      {
        'src/ambiguous.ts': requireSource,
        'src/ambiguous.tsx': requireSource,
        'src/esm.mts': requireSource,
        'src/commonjs.cts': requireSource,
      },
      {
        name: 'commonjs-fixture',
        private: true,
        type: 'commonjs',
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(commonjs.directory)
      for (const file of ['src/ambiguous.ts', 'src/ambiguous.tsx', 'src/commonjs.cts']) {
        expect(ruleIdsFor(result, file)).not.toContain('typescript/no-require-imports')
        expect(ruleIdsFor(result, file)).not.toContain('unicorn/prefer-module')
      }
      expect(ruleIdsFor(result, 'src/esm.mts')).toContain('typescript/no-require-imports')
      expect(ruleIdsFor(result, 'src/esm.mts')).toContain('unicorn/prefer-module')
      for (const file of [
        'src/ambiguous.ts',
        'src/ambiguous.tsx',
        'src/esm.mts',
        'src/commonjs.cts',
      ]) {
        expect(ruleIdsFor(result, file)).toContain('no-debugger')
      }
    } finally {
      commonjs.remove()
    }
  })

  it('falls back to JavaScript rules on typed files when TypeScript is explicitly disabled', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ts-fallback-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  typescript: false,
  javascript: { overrides: { 'no-debugger': 'error' } },
  overrides: { typescript: { 'typescript/no-explicit-any': 'error' } },
})
`,
      {
        'src/fallback.ts': 'debugger\nexport const value: any = 1\n',
        'src/fallback.tsx':
          'debugger\nexport const value: any = 1\nexport default function Card() { return <div /> }\n',
        'src/fallback.mts': 'debugger\nexport const value: any = 1\n',
        'src/fallback.cts': 'debugger\nexport const value: any = 1\n',
      },
      {
        name: 'fallback-fixture',
        private: true,
        type: 'module',
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory)
      for (const file of [
        'src/fallback.ts',
        'src/fallback.tsx',
        'src/fallback.mts',
        'src/fallback.cts',
      ]) {
        expect(ruleIdsFor(result, file)).toContain('no-debugger')
        expect(ruleIdsFor(result, file)).not.toContain('typescript/no-explicit-any')
      }
    } finally {
      fixture.remove()
    }
  })

  it('keeps JavaScript and TypeScript overrides isolated in real diagnostics', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ts-isolation-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  javascript: {
    overrides: { 'no-debugger': 'off', 'no-alert': 'error' },
  },
  typescript: {
    overrides: { 'no-alert': 'off' },
  },
})
`,
      {
        'src/js.js': "debugger\nalert('js')\n",
        'src/ts.ts': "debugger\nalert('ts')\n",
      },
      {
        name: 'isolation-fixture',
        private: true,
        type: 'module',
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory)
      expect(result.diagnostics.map(item => `${item.file}:${item.ruleId}`)).toEqual([
        'src/js.js:no-alert',
        'src/ts.ts:no-debugger',
      ])
    } finally {
      fixture.remove()
    }
  })

  it('exercises the TypeScript no-redeclare builtinGlobals option', () => {
    const source = (overrides: Record<string, unknown>): string =>
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  typescript: {
    overrides: { 'no-var': 'off', 'prefer-const': 'off', ...${JSON.stringify(overrides)} },
  },
})
`
    const files = { 'src/global.ts': 'var Object = 1\n' }
    const manifest = {
      name: 'redeclare-fixture',
      private: true,
      type: 'module',
      devDependencies: { typescript: '*' },
    }
    const relaxed = createNativeProject(
      'lumirelle-native-ts-redeclare-off-',
      source({}),
      files,
      manifest,
    )
    try {
      const result = lintNativeProject(relaxed.directory)
      expect(result.status).toBe(0)
      expect(result.diagnostics).toEqual([])
    } finally {
      relaxed.remove()
    }

    const strict = createNativeProject(
      'lumirelle-native-ts-redeclare-on-',
      source({ 'typescript/no-redeclare': ['error', { builtinGlobals: true }] }),
      files,
      manifest,
    )
    try {
      const result = runNativeOxlint(strict.directory, [
        '--format',
        'json',
        '--config',
        join(strict.directory, 'oxlint.config.mjs'),
        'src',
      ])
      expect(result.status).toBe(1)
      const report = JSON.parse(result.stdout.slice(result.stdout.indexOf('{'))) as {
        diagnostics: Array<{ message: string }>
      }
      expect(report.diagnostics).toHaveLength(1)
      expect(report.diagnostics[0]?.message).toContain(
        "'Object' is already defined as a built-in global variable",
      )
    } finally {
      strict.remove()
    }
  })

  it('reports conditional TypeScript type-aware fallbacks in real diagnostics', () => {
    const source = (typeAware: boolean): string =>
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({ typescript: true, typeAware: ${typeAware} })
`
    const files = {
      'src/fallback.ts':
        "export async function work(): Promise<number> {\n  return 1\n}\nexport const found = 'abcdef'.indexOf('cd') !== -1\n",
    }
    const manifest = {
      name: 'type-aware-fallback-fixture',
      private: true,
      type: 'module',
      devDependencies: { typescript: '*' },
    }
    const off = createNativeProject(
      'lumirelle-native-ts-aware-off-',
      source(false),
      files,
      manifest,
    )
    try {
      const result = lintNativeProject(off.directory)
      expect(ruleIdsFor(result, 'src/fallback.ts')).toContain('require-await')
      expect(ruleIdsFor(result, 'src/fallback.ts')).toContain('unicorn/prefer-includes')
    } finally {
      off.remove()
    }

    const on = createNativeProject('lumirelle-native-ts-aware-on-', source(true), files, manifest)
    try {
      const result = lintNativeProject(on.directory)
      expect(ruleIdsFor(result, 'src/fallback.ts')).not.toContain('require-await')
      expect(ruleIdsFor(result, 'src/fallback.ts')).not.toContain('unicorn/prefer-includes')
    } finally {
      on.remove()
    }
  })

  it('covers declarations, tests and config scripts without changing test exceptions', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ts-surfaces-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint()
`,
      {
        'src/types.d.ts': 'declare const value: any\n',
        'src/clean-types.d.ts': 'declare const cleanValue: string\n',
        'src/sample.test.ts':
          'export const value: any = 1\nexport const nested = a(() => b(() => c(() => d(() => 1))))\n',
        'src/production.ts': 'export const nested = a(() => b(() => c(() => d(() => 1))))\n',
        'scripts/config.ts': 'debugger\n',
        'config/vite.config.ts': 'debugger\n',
      },
      {
        name: 'surface-fixture',
        private: true,
        type: 'module',
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory, ['src', 'scripts', 'config'])
      expect(ruleIdsFor(result, 'src/types.d.ts')).toContain('typescript/no-explicit-any')
      expect(ruleIdsFor(result, 'src/clean-types.d.ts')).not.toContain('typescript/no-explicit-any')
      expect(ruleIdsFor(result, 'src/sample.test.ts')).toContain('typescript/no-explicit-any')
      expect(ruleIdsFor(result, 'src/sample.test.ts')).not.toContain('max-nested-callbacks')
      expect(ruleIdsFor(result, 'src/production.ts')).toContain('max-nested-callbacks')
      expect(ruleIdsFor(result, 'scripts/config.ts')).toContain('no-debugger')
      expect(ruleIdsFor(result, 'config/vite.config.ts')).toContain('no-debugger')
    } finally {
      fixture.remove()
    }
  })

  it('layers TypeScript checks on typed Vue components and retires JavaScript-only rules', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ts-vue-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  javascript: { overrides: { 'no-undef': 'error' } },
})
`,
      {
        'components/Card.vue':
          '<script setup lang="ts">\nconst value: any = 1\ndebugger\n</script>\n<template><div /></template>\n',
      },
      {
        name: 'vue-typescript-fixture',
        private: true,
        type: 'module',
        dependencies: { vue: '*' },
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory, ['components'])
      const rules = ruleIdsFor(result, 'components/Card.vue')
      expect(rules).toContain('typescript/no-explicit-any')
      expect(rules).toContain('no-debugger')
      expect(rules).not.toContain('no-undef')
    } finally {
      fixture.remove()
    }
  })
})
