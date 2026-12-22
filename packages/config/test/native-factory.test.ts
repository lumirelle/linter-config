import type { OxlintConfig } from 'oxlint'
import type { Rules } from '../src'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { minimatch } from 'minimatch'
import { describe, expect, it } from 'vitest'
import { createNativeProject, lintNativeProject, PACKAGE_ENTRY_URL } from './helpers/native-oxlint'

const { default: oxlint, oxlint: namedOxlint } = await import('../dist/index.mjs')

const root = fileURLToPath(new URL('../', import.meta.url))

/** All rule entries the resolved native Oxlint configuration sets, at root or in overrides. */
function rulesOf(config: OxlintConfig): Rules {
  const rules: Rules = { ...config.rules }
  for (const override of config.overrides ?? []) {
    Object.assign(rules, override.rules ?? {})
  }
  return rules
}

/** The resolved override carrying `ruleId`; a missing override fails loudly. */
function overrideWith(
  config: OxlintConfig,
  ruleId: string,
): NonNullable<OxlintConfig['overrides']>[number] {
  const override = (config.overrides ?? []).find(item => ruleId in (item.rules ?? {}))
  if (!override) {
    throw new Error(`No resolved Oxlint override carries "${ruleId}".`)
  }
  return override
}

/** Effective rules for one file after applying every matching resolved override in order. */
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

describe('native Oxlint factory', () => {
  it('exports the factory as both default and named export', () => {
    expect(typeof oxlint).toBe('function')
    expect(namedOxlint).toBe(oxlint)
  })

  it('resolves the JavaScript fallback baseline with correctness disabled and conditional rules', async () => {
    const config = await oxlint({ typescript: false })

    expect(Array.isArray(config)).toBe(false)
    expect(config.categories).toEqual({ correctness: 'off' })
    expect(rulesOf(config)).toMatchObject({
      'eqeqeq': ['error', 'smart'],
      'max-nested-callbacks': 'off',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-debugger': 'error',
      'no-throw-literal': 'error',
      'node/no-path-concat': 'error',
      'prefer-promise-reject-errors': 'error',
      'unicorn/prefer-module': 'error',
    })
    expect(config.options).toBeUndefined()
  })

  it('builds a thenable Composer with the full named editing surface', () => {
    const composer = oxlint()

    expect(typeof composer.then).toBe('function')
    for (const method of [
      'append',
      'prepend',
      'insertBefore',
      'insertAfter',
      'override',
      'replace',
      'remove',
      'overrideRules',
      'removeRules',
    ] as const) {
      expect(typeof composer[method]).toBe('function')
    }
  })

  it('emits only explicit typeAware and typeCheck values', async () => {
    const typeAwareFalse = await oxlint({ typeAware: false })
    const typeCheckTrue = await oxlint({ typeCheck: true })
    const bothFalse = await oxlint({ typeAware: false, typeCheck: false })
    expect(typeAwareFalse.options).toEqual({ typeAware: false })
    expect(typeCheckTrue.options).toEqual({ typeCheck: true })
    expect(bothFalse.options).toEqual({
      typeAware: false,
      typeCheck: false,
    })

    const removed = await oxlint({ typeAware: true }).remove('lumirelle/type-aware')
    expect(removed.options).toBeUndefined()
  })

  it('extends default ignores and replaces them with a callback over a fresh copy', async () => {
    const extended = await oxlint({ ignores: ['generated/**'] })
    expect(extended.ignorePatterns).toContain('/**/dist')
    expect(extended.ignorePatterns).toContain('/generated/**')

    const received: string[][] = []
    const replaced = await oxlint({
      ignores: originals => {
        received.push([...originals])
        originals.push('mutated/**')
        return ['custom-only/**']
      },
    })
    expect(replaced.ignorePatterns).toEqual(['/custom-only/**'])
    expect(received[0]).toContain('**/dist')
    expect(received[0]).not.toContain('mutated/**')

    const second = await oxlint({
      ignores: originals => {
        expect(originals).not.toContain('mutated/**')
        return originals
      },
    })
    expect(second.ignorePatterns).not.toContain('/mutated/**')
  })

  it('merges flat block and module override precedence into named blocks', async () => {
    const config = await oxlint({
      overrides: {
        javascript: { 'no-alert': 'error', 'no-console': 'warn' },
        typescript: { 'typescript/no-explicit-any': 'off' },
        jsx: { 'jsx-a11y/alt-text': 'error' },
      },
      javascript: { overrides: { 'no-console': 'error' } },
      typescript: {
        overrides: { 'typescript/no-explicit-any': 'warn' },
        overridesTypeAware: { 'typescript/no-floating-promises': 'error' },
      },
      jsx: { a11y: { overrides: { 'jsx-a11y/alt-text': 'warn' } } },
      react: {
        files: ['apps/web/**/*.tsx'],
        overrides: { 'react/rules-of-hooks': 'error' },
      },
    })

    const jsRules = effectiveRules(config, 'src/example.js')
    expect(jsRules['no-alert']).toBe('error')
    expect(jsRules['no-console']).toBe('error')
    const tsRules = effectiveRules(config, 'src/example.ts')
    expect(tsRules['typescript/no-explicit-any']).toBe('warn')
    expect(tsRules['typescript/no-floating-promises']).toBe('error')
    expect(effectiveRules(config, 'src/example.tsx')['jsx-a11y/alt-text']).toBe('warn')
    expect(effectiveRules(config, 'apps/web/example.tsx')['react/rules-of-hooks']).toBe('error')
    expect(overrideWith(config, 'react/rules-of-hooks').files).toEqual(['apps/web/**/*.tsx'])
  })

  it('accepts nested arrays, falsy inputs and awaitables in userConfigs', async () => {
    const config = await oxlint(
      undefined,
      [
        { files: ['nested/**'], rules: { 'no-var': 'error' } },
        false,
        null,
        undefined,
        [{ files: ['deep/**'], rules: { 'no-eval': 'error' } }],
      ],
      Promise.resolve({ files: ['async/**'], rules: { 'no-with': 'error' } }),
    )

    const rules = rulesOf(config)
    expect(rules['no-var']).toBe('error')
    expect(rules['no-eval']).toBe('error')
    expect(rules['no-with']).toBe('error')
  })

  it('supports append, prepend, insert, override, replace, remove and rule edits', async () => {
    const config = await oxlint({
      typescript: false,
      node: { overrides: { 'no-console': 'warn', 'node/no-path-concat': 'warn' } },
      vitest: { overrides: { 'no-debugger': 'error', 'no-console': 'warn' } },
    })
      .override('lumirelle/javascript', block => ({
        ...block,
        rules: { ...block.rules, 'no-alert': 'error' },
      }))
      .override('lumirelle/javascript', { rules: { 'no-console': 'error' } })
      .overrideRules({ 'no-console': 'error' })
      .removeRules('no-debugger')
      .insertBefore('lumirelle/node', {
        name: 'consumer/before',
        files: ['src/**'],
        rules: { 'consumer/before-rule': 'error' },
      })
      .insertAfter('lumirelle/node', {
        name: 'consumer/after',
        files: ['src/**'],
        rules: { 'consumer/after-rule': 'error' },
      })
      .replace('lumirelle/vitest', {
        name: 'consumer/vitest',
        files: ['specs/**'],
        rules: { 'no-console': 'warn' },
      })
      .prepend({ name: 'consumer/prepend', files: ['src/**'], rules: { 'no-var': 'error' } })
      .append({ name: 'consumer/append', files: ['src/**'], rules: { 'no-call': 'error' } })

    const rules = rulesOf(config)
    expect(rules['no-alert']).toBe('error')
    expect(rules['no-console']).toBe('warn')
    expect(rules['node/no-path-concat']).toBe('warn')
    expect(rules['no-debugger']).toBeUndefined()
    expect(rules['consumer/before-rule']).toBe('error')
    expect(rules['consumer/after-rule']).toBe('error')
    expect(rules['no-var']).toBe('error')
    expect(rules['no-call']).toBe('error')

    const overrides = config.overrides ?? []
    const indexOfRule = (ruleId: string) =>
      overrides.findIndex(override => ruleId in (override.rules ?? {}))
    expect(indexOfRule('consumer/before-rule')).toBeLessThan(indexOfRule('node/no-path-concat'))
    expect(indexOfRule('consumer/after-rule')).toBeGreaterThan(indexOfRule('node/no-path-concat'))
    expect(indexOfRule('no-var')).toBe(0)
    expect(indexOfRule('no-call')).toBe(overrides.length - 1)
  })

  it('removes a named block and replaces its old contents', async () => {
    const removed = await oxlint({
      typescript: false,
      vitest: { overrides: { 'consumer/vitest-rule': 'error' } },
    }).remove('lumirelle/vitest')
    expect(rulesOf(removed)['consumer/vitest-rule']).toBeUndefined()

    const replaced = await oxlint({
      typescript: false,
      vitest: { overrides: { 'consumer/vitest-rule': 'error' } },
    }).replace('lumirelle/vitest', {
      name: 'consumer/vitest',
      files: ['specs/**'],
      rules: { 'consumer/vitest-rule': 'warn' },
    })
    expect(rulesOf(replaced)['consumer/vitest-rule']).toBe('warn')
    expect(overrideWith(replaced, 'consumer/vitest-rule').files).toEqual(['specs/**'])
  })

  it('scopes each enabled target block and lets target files replace its scope', async () => {
    const config = await oxlint({
      javascript: { overrides: { 'no-alert': 'error' } },
      typescript: { overrides: { 'typescript/no-explicit-any': 'error' } },
      node: { overrides: { 'no-console': 'error' } },
      jsx: { a11y: { files: ['apps/web/**/*.tsx'], overrides: { 'jsx-a11y/alt-text': 'error' } } },
      react: { files: ['apps/web/**/*.tsx'], overrides: { 'react/rules-of-hooks': 'error' } },
      nextjs: {
        files: ['apps/site/**/*.tsx'],
        overrides: { 'nextjs/no-assign-module-variable': 'error' },
      },
      vue: {
        files: ['apps/web/**/*.vue'],
        overrides: { 'vue/no-arrow-functions-in-watch': 'error' },
      },
      jest: { files: ['legacy/**/*.test.js'], overrides: { 'jest/no-disabled-tests': 'error' } },
      vitest: { files: ['specs/**/*.test.ts'], overrides: { 'vitest/no-disabled-tests': 'error' } },
    })

    const jsFiles = overrideWith(config, 'no-alert').files
    expect(jsFiles).toEqual(
      expect.arrayContaining(['**/*.js', '**/*.jsx', '**/*.mjs', '**/*.cjs', '**/*.vue']),
    )
    expect(jsFiles).not.toContain('**/*.tsx')
    const tsFiles = overrideWith(config, 'typescript/no-explicit-any').files
    expect(tsFiles).toEqual(
      expect.arrayContaining([
        '**/*.ts',
        '**/*.tsx',
        '**/*.mts',
        '**/*.cts',
        '**/*.svelte',
        '**/*.astro',
      ]),
    )
    expect(tsFiles).not.toContain('**/*.vue')
    expect(overrideWith(config, 'jsx-a11y/alt-text').files).toEqual(['apps/web/**/*.tsx'])
    expect(overrideWith(config, 'react/rules-of-hooks').files).toEqual(['apps/web/**/*.tsx'])
    expect(overrideWith(config, 'nextjs/no-assign-module-variable').files).toEqual([
      'apps/site/**/*.tsx',
    ])
    expect(overrideWith(config, 'vue/no-arrow-functions-in-watch').files).toEqual([
      'apps/web/**/*.vue',
    ])
    expect(overrideWith(config, 'jest/no-disabled-tests').files).toEqual(['legacy/**/*.test.js'])
    expect(overrideWith(config, 'vitest/no-disabled-tests').files).toEqual(['specs/**/*.test.ts'])
  })

  it('merges both override forms for every block with module form winning', async () => {
    const config = await oxlint({
      overrides: {
        javascript: { 'no-alert': 'off' },
        typescript: { 'typescript/no-explicit-any': 'off' },
        jsx: { 'jsx-a11y/alt-text': 'off' },
        react: { 'react/rules-of-hooks': 'off' },
        nextjs: { 'nextjs/no-assign-module-variable': 'off' },
        vue: { 'vue/no-import-compiler-macros': 'off' },
        node: { 'node/no-path-concat': 'off' },
        jest: { 'jest/no-disabled-tests': 'off' },
        vitest: { 'vitest/no-disabled-tests': 'off' },
      },
      javascript: { overrides: { 'no-alert': 'warn' } },
      typescript: { overrides: { 'typescript/no-explicit-any': 'warn' } },
      jsx: { a11y: { overrides: { 'jsx-a11y/alt-text': 'warn' } } },
      react: { overrides: { 'react/rules-of-hooks': 'warn' } },
      nextjs: { overrides: { 'nextjs/no-assign-module-variable': 'warn' } },
      vue: { overrides: { 'vue/no-import-compiler-macros': 'warn' } },
      node: { overrides: { 'node/no-path-concat': 'warn' } },
      jest: { overrides: { 'jest/no-disabled-tests': 'warn' } },
      vitest: { overrides: { 'vitest/no-disabled-tests': 'warn' } },
    })

    expect(effectiveRules(config, 'src/example.js')).toMatchObject({
      'no-alert': 'warn',
      'node/no-path-concat': 'warn',
    })
    expect(effectiveRules(config, 'src/example.ts')).toMatchObject({
      'typescript/no-explicit-any': 'warn',
    })
    expect(effectiveRules(config, 'src/example.tsx')).toMatchObject({
      'jsx-a11y/alt-text': 'warn',
      'react/rules-of-hooks': 'warn',
      'nextjs/no-assign-module-variable': 'warn',
    })
    expect(effectiveRules(config, 'src/example.vue')).toMatchObject({
      'vue/no-import-compiler-macros': 'warn',
    })
    expect(effectiveRules(config, 'src/example.test.js')['jest/no-disabled-tests']).toBe('warn')
    expect(effectiveRules(config, 'src/example.test.ts')['vitest/no-disabled-tests']).toBe('warn')
  })

  it('resolves built-ins through block, module, semantic, appended and Composer overrides', async () => {
    const defaults = await oxlint({ vue: true })
    expect(rulesOf(defaults)['vue/no-import-compiler-macros']).toBe('error')

    const blockOverride = await oxlint({
      overrides: { vue: { 'vue/no-import-compiler-macros': 'off' } },
      vue: true,
    })
    expect(rulesOf(blockOverride)['vue/no-import-compiler-macros']).toBe('off')

    const moduleOverride = await oxlint({
      overrides: { vue: { 'vue/no-import-compiler-macros': 'off' } },
      vue: { overrides: { 'vue/no-import-compiler-macros': 'warn' } },
    })
    expect(rulesOf(moduleOverride)['vue/no-import-compiler-macros']).toBe('warn')

    const semanticOverride = await oxlint({
      typescript: {
        overrides: { 'typescript/no-floating-promises': 'off' },
        overridesTypeAware: { 'typescript/no-floating-promises': 'warn' },
      },
      overrides: {
        typescript: { 'typescript/no-floating-promises': 'error' },
      },
    })
    expect(rulesOf(semanticOverride)['typescript/no-floating-promises']).toBe('warn')

    const appended = await oxlint(
      {
        vue: { overrides: { 'vue/no-import-compiler-macros': 'warn' } },
      },
      {
        files: ['web/**/*.vue'],
        rules: { 'vue/no-import-compiler-macros': 'error' },
      },
    )
    expect(rulesOf(appended)['vue/no-import-compiler-macros']).toBe('error')

    const composed = await oxlint({
      vue: { overrides: { 'vue/no-import-compiler-macros': 'warn' } },
    })
      .override('lumirelle/vue', { rules: { 'vue/no-import-compiler-macros': 'error' } })
      .overrideRules({ 'vue/no-import-compiler-macros': 'off' })
    expect(rulesOf(composed)['vue/no-import-compiler-macros']).toBe('off')
  })

  it('disables explicit targets and omitted accessibility while still enabling forced objects', async () => {
    const disabled = await oxlint({
      typescript: false,
      react: false,
      nextjs: false,
      vue: false,
      node: false,
      jest: false,
      vitest: false,
      jsx: false,
      overrides: {
        javascript: { 'no-alert': 'off' },
        typescript: { 'typescript/no-explicit-any': 'off' },
        jsx: { 'jsx-a11y/alt-text': 'off' },
        react: { 'react/rules-of-hooks': 'off' },
        nextjs: { 'nextjs/no-assign-module-variable': 'off' },
        vue: { 'vue/no-arrow-functions-in-watch': 'off' },
        node: { 'node/no-path-concat': 'off' },
        jest: { 'jest/no-disabled-tests': 'off' },
        vitest: { 'vitest/no-disabled-tests': 'off' },
      },
    })
    const disabledRules = rulesOf(disabled)
    expect(disabledRules).toMatchObject({
      'max-nested-callbacks': 'off',
      'no-alert': 'off',
      'no-throw-literal': 'error',
      'prefer-promise-reject-errors': 'error',
    })
    for (const ruleId of [
      'typescript/no-explicit-any',
      'jsx-a11y/alt-text',
      'react/rules-of-hooks',
      'nextjs/no-assign-module-variable',
      'vue/no-arrow-functions-in-watch',
      'node/no-path-concat',
      'jest/no-disabled-tests',
      'vitest/no-disabled-tests',
    ]) {
      expect(disabledRules[ruleId], ruleId).toBeUndefined()
    }

    const noA11y = await oxlint({
      react: { overrides: { 'react/rules-of-hooks': 'error' } },
      jsx: false,
      overrides: { jsx: { 'jsx-a11y/alt-text': 'error' } },
    })
    expect(rulesOf(noA11y)).toMatchObject({ 'react/rules-of-hooks': 'error' })
    expect(rulesOf(noA11y)['jsx-a11y/alt-text']).toBeUndefined()

    const omittedA11y = await oxlint({
      react: { overrides: { 'react/rules-of-hooks': 'error' } },
      overrides: { jsx: { 'jsx-a11y/alt-text': 'error' } },
    })
    expect(overrideWith(omittedA11y, 'jsx-a11y/alt-text').files).toEqual(
      expect.arrayContaining(['**/*.jsx', '**/*.tsx']),
    )

    const forced = await oxlint({
      overrides: { jsx: { 'jsx-a11y/alt-text': 'error' } },
      jsx: { a11y: true },
    })
    expect(overrideWith(forced, 'jsx-a11y/alt-text').files).toEqual(
      expect.arrayContaining(['**/*.jsx', '**/*.tsx']),
    )
  })

  it('emits declarations for the public exported contract', () => {
    const declarations = readFileSync(join(root, 'dist/index.d.mts'), 'utf8')
    expect(declarations).toContain('declare function oxlint')
    expect(declarations).toContain('oxlint as default')
    expect(declarations).toContain('export {')
    expect(declarations).toContain('typeAware')
    expect(declarations).toContain('typeCheck')
    expect(
      declarations.match(
        /@see https:\/\/oxc\.rs\/docs\/guide\/usage\/linter\/nested-config\.html#what-to-expect/g,
      ),
    ).toHaveLength(2)
    expect(declarations.match(/Root config only\./g)).toHaveLength(2)
    expect(declarations).toContain('in a nested config, even when set to `false`.')
    expect(declarations).toContain('The factory records this setting on `globalThis`')
    expect(declarations).not.toContain('nested?:')
    expect(declarations).not.toContain("type: 'lib'")
  })
})

describe('public native factory in a real Oxlint 1.98 consumer fixture', () => {
  it('appends a scoped rule and reports only the expected diagnostic', () => {
    const fixture = createNativeProject(
      'lumirelle-native-diagnostic-',
      `import oxlint, { oxlint as namedOxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

if (oxlint !== namedOxlint) {
  throw new Error('The default and named exports must be the same factory.')
}

export default oxlint().append({
  files: ['src/scoped.js'],
  rules: { 'no-console': ['error', { allow: [] }] },
})
`,
      {
        'src/scoped.js': "console.warn('scoped')\n",
        'src/unscoped.js': "console.warn('unscoped')\n",
        'src/correctness.js': 'export const value = 1\n',
      },
    )

    try {
      const result = lintNativeProject(fixture.directory)
      expect(result.status).toBe(1)
      expect(result.files).toBe(3)
      expect(result.diagnostics).toEqual([
        {
          file: 'src/scoped.js',
          ruleId: 'no-console',
          severity: 'error',
          line: 1,
          column: 1,
        },
      ])
    } finally {
      fixture.remove()
    }
  })

  it('applies default, extended and native Git ignores during discovery', () => {
    const fixture = createNativeProject(
      'lumirelle-native-ignores-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint({
  ignores: ['generated/**'],
  javascript: { overrides: { 'no-debugger': 'error' } },
})
`,
      {
        '.gitignore': 'scratch.js\n',
        'dist/bundle.js': 'debugger\n',
        'generated/out.js': 'debugger\n',
        'scratch.js': 'debugger\n',
        'src/index.js': 'debugger\n',
      },
    )

    try {
      const git = spawnSync('git', ['init', '--quiet'], {
        cwd: fixture.directory,
        encoding: 'utf8',
      })
      expect(git.status).toBe(0)

      const result = lintNativeProject(fixture.directory, ['.'])
      expect(result.status).toBe(1)
      expect(result.diagnostics.map(diagnostic => diagnostic.file)).toEqual(['src/index.js'])
    } finally {
      fixture.remove()
    }
  })

  it('replaces default ignores with callback output during discovery', () => {
    const fixture = createNativeProject(
      'lumirelle-native-callback-ignores-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint({
  ignores: originals => (originals.includes('**/dist') ? ['custom/**'] : []),
  javascript: { overrides: { 'no-debugger': 'error' } },
})
`,
      {
        'custom/out.js': 'debugger\n',
        'dist/bundle.js': 'debugger\n',
        'src/index.js': 'debugger\n',
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['src', 'dist', 'custom'])
      expect(result.status).toBe(1)
      expect(result.files).toBe(2)
      expect(result.diagnostics.map(diagnostic => diagnostic.file)).toEqual([
        'dist/bundle.js',
        'src/index.js',
      ])
    } finally {
      fixture.remove()
    }
  })

  it('leaves unselected correctness diagnostics off in the baseline', () => {
    const fixture = createNativeProject(
      'lumirelle-native-baseline-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint()
`,
      {
        'src/correctness.js': 'export const control = /\\u001F/\n',
      },
    )

    try {
      const result = lintNativeProject(fixture.directory)
      expect(result.status).toBe(0)
      expect(result.files).toBe(1)
      expect(result.diagnostics).toEqual([])
    } finally {
      fixture.remove()
    }
  })
})
