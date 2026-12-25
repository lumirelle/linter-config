import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isJsonObject, parseJsonChecked } from '../../../scripts/json'
import type { Rules } from '../src'
import { oxlint } from '../src'
import { conditions, rules as inventory } from '../src/oxlint/rules'
import { asRules, configSource, effectiveRules, resolveConsumerConfig } from './helpers/effective-config'
import {
  createNativeProject,
  lintNativeProject,
  ruleIdsFor,
  runNativeOxlint,
  PACKAGE_ENTRY_URL,
} from './helpers/native-oxlint'

const TEST_EXCEPTION: Rules = {
  ...conditions.tests.rules,
  ...conditions.tooling.node,
  ...conditions.tooling.inferredReturns,
}
const NODE_RULES = asRules(inventory.node)
const NODE_COMMONJS_RULES = conditions.node.commonjsOnly
const TYPESCRIPT_RULES = asRules(inventory.typescript)
const TYPESCRIPT_TYPE_AWARE = conditions.typescript.typeAware
const TYPESCRIPT_ESM_ONLY = conditions.typescript.esmOnly

const TYPESCRIPT_MODULE_RULES: Rules = { ...TYPESCRIPT_RULES, ...TYPESCRIPT_TYPE_AWARE.off }

const TYPESCRIPT_ESM_RULES: Rules = {
  ...TYPESCRIPT_MODULE_RULES,
  ...TYPESCRIPT_ESM_ONLY,
}

interface DiagnosticReport {
  diagnostics: { message?: string }[]
}

function isDiagnosticReport(value: unknown): value is DiagnosticReport {
  return isJsonObject(value) && Array.isArray(value.diagnostics)
}

function pluginName(rule: string): string {
  return rule.includes('/') ? rule.slice(0, rule.indexOf('/')) : 'eslint'
}

describe('typescript rule inventory', () => {
  it('carries all 410 approved selections across every nonempty TypeScript plugin', () => {
    expect(Object.keys(TYPESCRIPT_RULES)).toHaveLength(410)
    const plugins = new Set(Object.keys(TYPESCRIPT_RULES).map((rule) => pluginName(rule)))
    expect([...plugins].toSorted()).toStrictEqual([
      'eslint',
      'import',
      'jsdoc',
      'oxc',
      'promise',
      'typescript',
      'unicorn',
    ])

    expect(TYPESCRIPT_RULES['typescript/no-redeclare']).toStrictEqual(['error', { builtinGlobals: false }])
    expect(TYPESCRIPT_RULES['typescript/no-misused-promises']).toStrictEqual(['error', { checksVoidReturn: false }])
    expect(TYPESCRIPT_RULES['prefer-object-spread']).toBe('off')
    expect(TYPESCRIPT_RULES['typescript/strict-boolean-expressions']).toStrictEqual([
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
    expect(TYPESCRIPT_ESM_ONLY).toStrictEqual({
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

  it('allows console output in tooling and inferred return types in scripts and config files', () => {
    const command = "function run() { console.log('ready') }\nrun()\n"
    const fixture = createNativeProject('lumirelle-commands-', configSource({ typescript: true }), {
      'scripts/build.ts': command,
      'src/vite.config.ts': command,
      'packages/app/vite.config.preview.mts': command,
      'src/build.config.cjs': "console.log('ready')\n",
      'packages/app/scripts/tools/build.mjs': "console.log('ready')\n",
      'src/cli.ts': command,
      'packages/app/cli/commands/init.mts': command,
      'cli.js': "console.log('ready')\n",
      'src/scripts.ts': command,
      'src/cli-helper.ts': command,
      'src/config.ts': command,
    })
    try {
      const result = lintNativeProject(fixture.directory, ['scripts', 'packages', 'src', 'cli.js'])
      expect(result.files).toBe(11)
      for (const file of [
        'scripts/build.ts',
        'src/vite.config.ts',
        'packages/app/vite.config.preview.mts',
        'src/build.config.cjs',
        'packages/app/scripts/tools/build.mjs',
        'cli.js',
      ]) {
        expect(ruleIdsFor(result, file), file).toStrictEqual([])
      }
      for (const file of ['src/cli.ts', 'packages/app/cli/commands/init.mts']) {
        expect(ruleIdsFor(result, file), file).toStrictEqual(['typescript/explicit-function-return-type'])
      }
      for (const file of ['src/scripts.ts', 'src/cli-helper.ts', 'src/config.ts']) {
        expect(ruleIdsFor(result, file).toSorted(), file).toStrictEqual([
          'no-console',
          'typescript/explicit-function-return-type',
        ])
      }
    } finally {
      fixture.remove()
    }
  })

  it('disables explicit return and boundary types for app projects by default', async () => {
    const lib = await oxlint({ typescript: true })
    expect(effectiveRules(lib, 'src/index.ts')['typescript/explicit-function-return-type']).toBe('error')
    expect(effectiveRules(lib, 'src/index.ts')['typescript/explicit-module-boundary-types']).toBe('error')

    const app = await oxlint({ typescript: true, type: 'app' })
    expect(effectiveRules(app, 'src/index.ts')['typescript/explicit-function-return-type']).toBe('off')
    expect(effectiveRules(app, 'src/index.ts')['typescript/explicit-module-boundary-types']).toBe('off')

    const overridden = await oxlint({
      type: 'app',
      typescript: {
        overrides: {
          'typescript/explicit-function-return-type': 'warn',
          'typescript/explicit-module-boundary-types': 'warn',
        },
      },
    })
    expect(effectiveRules(overridden, 'src/index.ts')['typescript/explicit-function-return-type']).toBe('warn')
    expect(effectiveRules(overridden, 'src/index.ts')['typescript/explicit-module-boundary-types']).toBe('warn')
  })

  it('disables no-process-exit in scripts and CLI files but not config files', async () => {
    for (const config of [await oxlint({ typescript: false }), await oxlint({ typescript: true })]) {
      for (const file of ['scripts/build.ts', 'packages/app/cli/init.ts', 'src/cli.ts', 'cli.js']) {
        expect(effectiveRules(config, file)['unicorn/no-process-exit'], file).toBe('off')
      }
      expect(effectiveRules(config, 'src/vite.config.ts')['unicorn/no-process-exit']).toBe('error')
    }
  })

  it('allows process.exit in scripts and CLI files in real diagnostics', () => {
    const fixture = createNativeProject('lumirelle-native-process-exit-', configSource({ typescript: true }), {
      'scripts/build.ts': 'process.exit(1)\n',
      'packages/app/cli/init.mts': 'process.exit(1)\n',
      'src/cli.ts': 'process.exit(1)\n',
      'src/vite.config.ts': 'process.exit(1)\n',
    })
    try {
      const result = lintNativeProject(fixture.directory, ['scripts', 'packages', 'src'])
      expect(result.status).toBe(1)
      expect(result.diagnostics).toStrictEqual([
        {
          file: 'src/vite.config.ts',
          ruleId: 'unicorn/no-process-exit',
          severity: 'error',
          line: 1,
          column: 1,
        },
      ])
    } finally {
      fixture.remove()
    }
  })

  it('respects language overrides and the JavaScript fallback in command files', async () => {
    const fallback = await oxlint({ typescript: false })
    expect(effectiveRules(fallback, 'scripts/build.ts')['no-console']).toBe('off')
    expect(effectiveRules(fallback, 'src/vite.config.mts')['no-console']).toBe('off')
    const config = await oxlint({
      javascript: { overrides: { 'no-console': 'warn' } },
      typescript: { overridesTypeAware: { 'typescript/explicit-function-return-type': 'warn' } },
    })
    expect(effectiveRules(config, 'cli.js')['no-console']).toBe('warn')
    expect(effectiveRules(config, 'scripts/build.ts')).toMatchObject({
      'no-console': 'off',
      'typescript/explicit-function-return-type': 'warn',
    })
  })

  it('allows unused declarations and CommonJS require calls without relaxing regular modules', async () => {
    const fallback = await oxlint({ typescript: false })
    for (const file of ['src/types.d.ts', 'src/types.d.mts', 'src/types.d.cts']) {
      expect(effectiveRules(fallback, file)['no-unused-vars'], file).toBe('off')
      expect(effectiveRules(fallback, file)['no-underscore-dangle'], file).toBe('off')
    }
    expect(effectiveRules(fallback, 'src/types.ts')['no-unused-vars']).toStrictEqual(
      inventory.javascript['no-unused-vars'],
    )

    const config = await oxlint({ typescript: true })
    for (const file of ['src/legacy.js', 'src/legacy.cjs', 'src/legacy.cts']) {
      expect(effectiveRules(config, file), file).not.toHaveProperty('typescript/no-require-imports')
    }
    expect(effectiveRules(config, 'src/module.mts')['typescript/no-require-imports']).toBe('error')
  })

  it('applies the exact reviewed TypeScript inventory on typed files when type-aware is off', async () => {
    const config = await oxlint({ typescript: true })

    for (const file of ['src/index.ts', 'src/component.tsx', 'src/module.mts']) {
      expect(effectiveRules(config, file), file).toStrictEqual({ ...TYPESCRIPT_ESM_RULES, ...NODE_RULES })
    }
    expect(effectiveRules(config, 'src/types.d.ts')).toStrictEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
      ...conditions.typescript.declarations,
    })
    for (const file of ['src/component.svelte', 'src/page.astro', 'components/Card.vue']) {
      expect(effectiveRules(config, file), file).toStrictEqual({ ...TYPESCRIPT_MODULE_RULES, ...NODE_RULES })
    }

    expect(effectiveRules(config, 'src/module.cts')).toStrictEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
    expect(effectiveRules(config, 'src/sample.test.ts')).toStrictEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
      ...TEST_EXCEPTION,
      ...inventory.vitest,
    })
    expect(effectiveRules(config, 'src/__tests__/sample.ts')).toStrictEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
      ...TEST_EXCEPTION,
      ...inventory.vitest,
    })
  })

  it('keeps semantic declarations and retires nonsemantic fallbacks when type-aware is on', async () => {
    const config = await oxlint({ typescript: true, typeAware: true })

    const rules = effectiveRules(config, 'src/index.ts')
    expect(rules).toStrictEqual({
      ...TYPESCRIPT_RULES,
      ...TYPESCRIPT_TYPE_AWARE.on,
      ...TYPESCRIPT_ESM_ONLY,
      ...NODE_RULES,
    })
    expect(rules['typescript/only-throw-error']).toBe('error')
    expect(rules['typescript/no-floating-promises']).toBe('error')
    expect(rules['typescript/strict-boolean-expressions']).toStrictEqual([
      'error',
      { allowNullableBoolean: true, allowNullableObject: true },
    ])
    expect(rules['no-throw-literal']).toBe('off')
    expect(rules['unicorn/prefer-includes']).toBe('off')
  })

  it('selects ESM-only TypeScript rules from the manifest type and typed extensions', () => {
    const commonjs = resolveConsumerConfig(
      { typescript: true },
      { name: 'commonjs-fixture', type: 'commonjs', devDependencies: { typescript: '*' } },
    )
    expect(effectiveRules(commonjs, 'src/ambiguous.ts')).toStrictEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
    expect(effectiveRules(commonjs, 'src/component.tsx')).toStrictEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
    expect(effectiveRules(commonjs, 'src/commonjs.cts')).toStrictEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
    expect(effectiveRules(commonjs, 'src/esm.mts')).toStrictEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })

    const esm = resolveConsumerConfig(
      { typescript: true },
      { name: 'esm-fixture', type: 'module', devDependencies: { typescript: '*' } },
    )
    expect(effectiveRules(esm, 'src/ambiguous.ts')).toStrictEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })
    expect(effectiveRules(esm, 'src/component.tsx')).toStrictEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })
    expect(effectiveRules(esm, 'src/esm.mts')).toStrictEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })
    expect(effectiveRules(esm, 'src/commonjs.cts')).toStrictEqual({
      ...TYPESCRIPT_MODULE_RULES,
      ...NODE_RULES,
      ...NODE_COMMONJS_RULES,
    })
  })

  it('detects both TypeScript signals and honors explicit enable and disable toggles', () => {
    for (const signal of ['typescript', '@typescript/native-preview']) {
      const config = resolveConsumerConfig(
        {},
        { name: 'signal-fixture', type: 'module', devDependencies: { [signal]: '*' } },
      )
      expect(effectiveRules(config, 'src/index.ts')).toStrictEqual({
        ...TYPESCRIPT_ESM_RULES,
        ...NODE_RULES,
      })
    }

    const forced = resolveConsumerConfig({ typescript: true }, { name: 'forced', type: 'module' })
    expect(effectiveRules(forced, 'src/index.ts')).toStrictEqual({
      ...TYPESCRIPT_ESM_RULES,
      ...NODE_RULES,
    })

    const disabled = resolveConsumerConfig(
      { typescript: false },
      { name: 'disabled', type: 'module', devDependencies: { typescript: '*' } },
    )
    const rules = effectiveRules(disabled, 'src/index.ts')
    expect(rules['typescript/no-explicit-any']).toBeUndefined()
    expect(rules['no-throw-literal']).toBe('error')
    const commonjs = resolveConsumerConfig({ typescript: false }, { name: 'cjs', type: 'commonjs' })
    for (const file of ['src/index.ts', 'src/component.tsx']) {
      expect(effectiveRules(disabled, file)['unicorn/prefer-module']).toBe('error')
      expect(effectiveRules(commonjs, file)['unicorn/prefer-module']).toBeUndefined()
    }
    expect(effectiveRules(commonjs, 'src/index.mts')['unicorn/prefer-module']).toBe('error')
  })

  it('keeps semantic declarations and applies the overridesTypeAware precedence hook', async () => {
    const config = await oxlint({ typescript: true })
    expect(effectiveRules(config, 'src/index.ts')).toMatchObject({
      'typescript/no-floating-promises': 'error',
      'typescript/only-throw-error': 'error',
      'typescript/prefer-promise-reject-errors': 'error',
      'typescript/require-await': 'error',
      'typescript/strict-boolean-expressions': ['error', { allowNullableBoolean: true, allowNullableObject: true }],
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
      `import { oxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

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
      expect(result.diagnostics.map((item) => [item.file, item.ruleId])).toContainEqual([
        'src/typed.ts',
        'typescript/no-explicit-any',
      ])
    } finally {
      fixture.remove()
    }
  })
})

describe('typescript diagnostics in real Oxlint 1.98 fixtures', () => {
  it('reports positive and negative fixtures for every nonempty TypeScript plugin', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ts-plugins-',
      configSource(),
      {
        'src/clean.ts': 'export const cleanValue = 1\n',
        'src/eslint.ts': 'debugger\n',
        'src/import.ts':
          "import dep from './dep'\nconst before = dep\nimport other from './dep'\nexport const value = before + other\n",
        'src/dep.ts': 'export default 1\n',
        'src/jsdoc.ts': '/**\n * @bogus tag\n */\nexport const value = 1\n',
        'src/oxc.ts': 'export const enum Mode { On = 1 }\n',
        'src/promise.ts': 'export const pending = new Promise((reject, resolve) => {\n  resolve(1)\n})\n',
        'src/typescript.ts': 'export const value: any = 1\n',
        'src/component.tsx': 'export const value: any = 1\nexport default function Component() { return <div /> }\n',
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

      expect(ruleIdsFor(result, 'src/clean.ts')).toStrictEqual([])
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
      configSource(),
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
      for (const file of ['src/module.ts', 'src/module.cts', 'src/module.mts', 'src/component.tsx']) {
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
      configSource(),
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
      for (const file of ['src/ambiguous.ts', 'src/ambiguous.tsx', 'src/esm.mts', 'src/commonjs.cts']) {
        expect(ruleIdsFor(result, file)).toContain('no-debugger')
      }
    } finally {
      commonjs.remove()
    }
  })

  it('falls back to JavaScript rules on typed files when TypeScript is explicitly disabled', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ts-fallback-',
      `import { oxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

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
        'src/fallback.mts': 'debugger\nmodule.exports = { value: 1 as any }\n',
        'src/fallback.cts': 'debugger\nmodule.exports = { value: 1 as any }\n',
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
      for (const file of ['src/fallback.ts', 'src/fallback.tsx', 'src/fallback.mts', 'src/fallback.cts']) {
        expect(ruleIdsFor(result, file)).toContain('no-debugger')
        expect(ruleIdsFor(result, file)).not.toContain('typescript/no-explicit-any')
      }
      expect(ruleIdsFor(result, 'src/fallback.mts')).toContain('unicorn/prefer-module')
      expect(ruleIdsFor(result, 'src/fallback.cts')).not.toContain('unicorn/prefer-module')
    } finally {
      fixture.remove()
    }
  })

  it('keeps JavaScript and TypeScript overrides isolated in real diagnostics', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ts-isolation-',
      `import { oxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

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
      expect(result.diagnostics.map((item) => `${item.file}:${item.ruleId}`)).toStrictEqual([
        'src/js.js:no-alert',
        'src/ts.ts:no-debugger',
      ])
    } finally {
      fixture.remove()
    }
  })

  it('exercises the TypeScript no-redeclare builtinGlobals option', () => {
    const source = (overrides: Record<string, unknown>): string =>
      `import { oxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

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
    const relaxed = createNativeProject('lumirelle-native-ts-redeclare-off-', source({}), files, manifest)
    try {
      const result = lintNativeProject(relaxed.directory)
      expect(result.status).toBe(0)
      expect(result.diagnostics).toStrictEqual([])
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
      const report = parseJsonChecked(result.stdout.slice(result.stdout.indexOf('{')), isDiagnosticReport)
      expect(report.diagnostics).toHaveLength(1)
      expect(report.diagnostics[0]?.message).toContain("'Object' is already defined as a built-in global variable")
    } finally {
      strict.remove()
    }
  })

  it('reports conditional TypeScript type-aware fallbacks in real diagnostics', () => {
    const source = (typeAware: boolean): string =>
      `import { oxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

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
    const off = createNativeProject('lumirelle-native-ts-aware-off-', source(false), files, manifest)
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
      configSource(),
      {
        'src/types.d.ts': 'declare const value: any\n',
        'src/clean-types.d.ts': 'declare const cleanValue: string\ndeclare const _privateValue: string\n',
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
      expect(ruleIdsFor(result, 'src/clean-types.d.ts')).not.toContain('no-underscore-dangle')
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
      `import { oxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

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
