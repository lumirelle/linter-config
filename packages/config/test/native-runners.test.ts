import type { OxlintConfig } from 'oxlint'
import type { RuleConfig, Rules } from '../src/native'
import type { Diagnostic } from './helpers/oxlint-binary'
import { minimatch } from 'minimatch'
import { describe, expect, it } from 'vitest'
import { conditions, rules as inventory } from '../src/native/rules'
import { createNativeProject, lintNativeProject, STAGED_FACTORY_URL } from './helpers/native-oxlint'

const { default: oxlint } = await import('../dist/native.mjs')

const TEST_EXCEPTION: Rules = { ...conditions.tests.rules }
const JEST_RULES: Rules = { ...inventory.jest }
const VITEST_RULES: Rules = { ...inventory.vitest }

const SKIPPED_TEST = "test.skip('skipped case', () => { expect(1).toBe(1) })\n"
const NESTED_BASELINE: RuleConfig = ['error', { max: 2 }]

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

/** Only the rule IDs owned by the Jest and Vitest runner modules. */
function runnerRulesOf(rules: Rules): Rules {
  return Object.fromEntries(
    Object.entries(rules).filter(
      ([ruleId]) => ruleId.startsWith('jest/') || ruleId.startsWith('vitest/'),
    ),
  )
}

describe('native runner rule inventory', () => {
  it('integrates the exact approved Jest and Vitest selections on conventional tests', async () => {
    expect(Object.keys(JEST_RULES)).toHaveLength(53)
    expect(Object.keys(VITEST_RULES)).toHaveLength(62)

    const config = await oxlint({ jest: true, vitest: true, typescript: true })

    for (const file of [
      'src/example.test.js',
      'src/example.test.ts',
      'src/example.test.tsx',
      'src/__tests__/helper.js',
      'src/__tests__/nested/deep.ts',
    ]) {
      const rules = effectiveRules(config, file)
      expect(runnerRulesOf(rules), file).toEqual({ ...JEST_RULES, ...VITEST_RULES })
      expect(rules['max-nested-callbacks'], file).toEqual(TEST_EXCEPTION['max-nested-callbacks'])
    }

    for (const file of ['src/example.js', 'src/example.ts', 'scripts/config.ts']) {
      const rules = effectiveRules(config, file)
      expect(runnerRulesOf(rules), file).toEqual({})
      expect(rules['max-nested-callbacks'], file).toEqual(
        inventory.javascript['max-nested-callbacks'],
      )
    }

    for (const [options, expectedRunner] of [
      [{ jest: true, vitest: false }, JEST_RULES],
      [{ jest: false, vitest: true }, VITEST_RULES],
      [{ jest: false, vitest: false }, {}],
    ] as const) {
      const single = await oxlint({ ...options, typescript: true })
      const rules = effectiveRules(single, 'src/example.test.js')
      expect(runnerRulesOf(rules)).toEqual(expectedRunner)
      expect(rules['max-nested-callbacks']).toEqual(TEST_EXCEPTION['max-nested-callbacks'])
    }
  })

  it('replaces each runner scope independently and disables nested callbacks on their union', async () => {
    const jestOverrides: Rules = {
      'jest/no-disabled-tests': 'warn',
      'jest/prefer-lowercase-title': ['warn', { ignore: ['test'] }],
    }
    const vitestOverrides: Rules = {
      'vitest/no-disabled-tests': 'warn',
    }
    const config = await oxlint({
      javascript: { overrides: { 'max-nested-callbacks': NESTED_BASELINE } },
      typescript: { overrides: { 'max-nested-callbacks': NESTED_BASELINE } },
      jest: {
        files: ['legacy/**/*.{js,ts}'],
        overrides: jestOverrides,
      },
      vitest: {
        files: ['specs/**/*.{js,ts}'],
        overrides: vitestOverrides,
      },
    })

    for (const file of ['legacy/a.js', 'legacy/nested/a.ts', 'specs/a.js', 'specs/nested/a.ts']) {
      const rules = effectiveRules(config, file)
      expect(runnerRulesOf(rules), file).toEqual(
        file.startsWith('legacy/')
          ? { ...JEST_RULES, ...jestOverrides }
          : { ...VITEST_RULES, ...vitestOverrides },
      )
      expect(rules['max-nested-callbacks'], file).toBe('off')
    }

    for (const file of ['src/a.test.js', 'src/a.test.ts', 'src/__tests__/helper.ts']) {
      const rules = effectiveRules(config, file)
      expect(runnerRulesOf(rules), file).toEqual({})
      expect(rules['max-nested-callbacks'], file).toBe('off')
    }

    for (const file of ['src/a.js', 'src/a.ts', 'scripts/config.ts']) {
      const rules = effectiveRules(config, file)
      expect(runnerRulesOf(rules), file).toEqual({})
      expect(rules['max-nested-callbacks'], file).toEqual(NESTED_BASELINE)
    }
  })

  it('keeps the test exception without leaking disabled runners or scoped overrides', async () => {
    const baselines = {
      javascript: { overrides: { 'max-nested-callbacks': NESTED_BASELINE } },
      typescript: { overrides: { 'max-nested-callbacks': NESTED_BASELINE } },
    }
    const disabled = await oxlint({
      ...baselines,
      jest: false,
      vitest: false,
      overrides: {
        jest: { 'jest/no-disabled-tests': 'warn' },
        vitest: { 'vitest/no-disabled-tests': 'warn' },
      },
    })

    for (const file of ['src/a.test.js', 'src/a.test.ts', 'src/__tests__/helper.ts']) {
      const rules = effectiveRules(disabled, file)
      expect(runnerRulesOf(rules), file).toEqual({})
      expect(rules['max-nested-callbacks'], file).toBe('off')
    }
    for (const file of ['src/a.js', 'src/a.ts', 'scripts/config.ts']) {
      const rules = effectiveRules(disabled, file)
      expect(runnerRulesOf(rules), file).toEqual({})
      expect(rules['max-nested-callbacks'], file).toEqual(NESTED_BASELINE)
    }

    const mixed = await oxlint({
      ...baselines,
      jest: false,
      vitest: {
        files: ['specs/**/*.{js,ts}'],
        overrides: { 'vitest/no-disabled-tests': 'warn' },
      },
      overrides: { jest: { 'jest/no-disabled-tests': 'warn' } },
    })

    for (const file of ['specs/a.js', 'specs/a.ts']) {
      const rules = effectiveRules(mixed, file)
      expect(runnerRulesOf(rules), file).toEqual({
        ...VITEST_RULES,
        'vitest/no-disabled-tests': 'warn',
      })
      expect(rules['max-nested-callbacks'], file).toBe('off')
    }
    for (const file of ['src/a.test.js', 'src/a.test.ts']) {
      const rules = effectiveRules(mixed, file)
      expect(runnerRulesOf(rules), file).toEqual({})
      expect(rules['max-nested-callbacks'], file).toBe('off')
    }
    for (const file of ['legacy/a.js', 'legacy/a.ts', 'src/a.js']) {
      const rules = effectiveRules(mixed, file)
      expect(runnerRulesOf(rules), file).toEqual({})
      expect(rules['max-nested-callbacks'], file).toEqual(NESTED_BASELINE)
    }
  })
})

describe('native runner diagnostics in Oxlint 1.98', () => {
  it('reports positive and negative fixtures for both runner plugins with default overlap', () => {
    const fixture = createNativeProject(
      'lumirelle-native-runner-diagnostics-',
      configSource('{ jest: true, vitest: true, typescript: true }'),
      {
        'src/disabled.test.js': SKIPPED_TEST,
        'src/disabled.test.ts': SKIPPED_TEST,
        'src/enabled.test.js': "test('runs', () => { expect(1).toBe(1) })\n",
        'src/enabled.test.ts': "test('runs', () => { expect(1).toBe(1) })\n",
        'src/todo.test.js': "test.todo('later')\n",
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)

      for (const file of ['src/disabled.test.js', 'src/disabled.test.ts']) {
        const diagnostics = runnerDiagnostics(result, file)
        expect(diagnostics, file).toContain('jest/no-disabled-tests:error')
        expect(diagnostics, file).toContain('vitest/no-disabled-tests:error')
      }

      for (const file of ['src/enabled.test.js', 'src/enabled.test.ts']) {
        const diagnostics = runnerDiagnostics(result, file)
        expect(
          diagnostics.filter(entry => entry.includes('/no-disabled-tests:')),
          file,
        ).toEqual([])
        expect(
          diagnostics.some(entry => entry.startsWith('jest/')),
          file,
        ).toBe(true)
        expect(
          diagnostics.some(entry => entry.startsWith('vitest/')),
          file,
        ).toBe(true)
      }

      const todo = result.diagnostics.find(
        diagnostic =>
          diagnostic.file === 'src/todo.test.js' && diagnostic.ruleId === 'vitest/warn-todo',
      )
      expect(todo?.severity).toBe('warning')
    } finally {
      fixture.remove()
    }
  })

  it('honors custom runner rule options and severities in real diagnostics', () => {
    const files = {
      'src/prefix.test.js': "it('GET /live', () => { expect(1).toBe(1) })\n",
      'src/ignore.test.js': "test('UPPER title', () => { expect(1).toBe(1) })\n",
    }

    const defaults = createNativeProject(
      'lumirelle-native-runner-options-default-',
      configSource('{ jest: true, vitest: true }'),
      files,
    )
    try {
      const result = lintNativeProject(defaults.directory, ['src'])
      expect(result.status).toBe(1)
      for (const file of Object.keys(files)) {
        const diagnostics = runnerDiagnostics(result, file)
        expect(diagnostics, file).toContain('jest/prefer-lowercase-title:error')
        expect(diagnostics, file).toContain('vitest/prefer-lowercase-title:error')
      }
    } finally {
      defaults.remove()
    }

    const custom = createNativeProject(
      'lumirelle-native-runner-options-custom-',
      configSource(`{
  jest: {
    overrides: {
      'jest/prefer-lowercase-title': ['warn', { allowedPrefixes: ['GET'] }],
    },
  },
  vitest: {
    overrides: {
      'vitest/prefer-lowercase-title': ['warn', { ignore: ['test'] }],
    },
  },
}`),
      files,
    )
    try {
      const result = lintNativeProject(custom.directory, ['src'])
      expect(result.status).toBe(1)
      const prefix = runnerDiagnostics(result, 'src/prefix.test.js')
      expect(prefix).not.toContain('jest/prefer-lowercase-title:warning')
      expect(prefix).toContain('vitest/prefer-lowercase-title:warning')

      const ignore = runnerDiagnostics(result, 'src/ignore.test.js')
      expect(ignore).toContain('jest/prefer-lowercase-title:warning')
      expect(ignore).not.toContain('vitest/prefer-lowercase-title:warning')
    } finally {
      custom.remove()
    }
  })

  it('splits runner scopes on JS and TS without leaking rules or the test exception', () => {
    const fixture = createNativeProject(
      'lumirelle-native-runner-split-diagnostics-',
      configSource(`{
  javascript: { overrides: { 'max-nested-callbacks': ['error', { max: 2 }] } },
  typescript: { overrides: { 'max-nested-callbacks': ['error', { max: 2 }] } },
  jest: {
    files: ['legacy/**/*.{js,ts}'],
    overrides: { 'jest/require-top-level-describe': 'warn' },
  },
  vitest: {
    files: ['specs/**/*.{js,ts}'],
  },
}`),
      {
        'legacy/disabled.js': `${SKIPPED_TEST}${nestedCallbacks()}`,
        'legacy/nested/disabled.ts': `${SKIPPED_TEST}${nestedCallbacks()}`,
        'legacy-other/disabled.js': `${SKIPPED_TEST}${nestedCallbacks()}`,
        'specs/disabled.js': `${SKIPPED_TEST}${nestedCallbacks()}`,
        'specs/nested/disabled.ts': `${SKIPPED_TEST}${nestedCallbacks()}`,
        'src/conventional.test.js': `${SKIPPED_TEST}${nestedCallbacks()}`,
        'src/conventional.test.ts': `${SKIPPED_TEST}${nestedCallbacks()}`,
        'src/ordinary.js': nestedCallbacks(),
        'src/ordinary.ts': nestedCallbacks(),
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, [
        'legacy',
        'legacy-other',
        'specs',
        'src',
      ])
      expect(result.status).toBe(1)

      for (const file of ['legacy/disabled.js', 'legacy/nested/disabled.ts']) {
        const diagnostics = runnerDiagnostics(result, file)
        expect(diagnostics, file).toContain('jest/require-top-level-describe:warning')
        expect(
          diagnostics.some(entry => entry.startsWith('vitest/')),
          file,
        ).toBe(false)
        expect(ruleCount(result, file, 'max-nested-callbacks'), file).toBe(0)
      }

      for (const file of ['specs/disabled.js', 'specs/nested/disabled.ts']) {
        const diagnostics = runnerDiagnostics(result, file)
        expect(diagnostics, file).toContain('vitest/require-top-level-describe:error')
        expect(
          diagnostics.some(entry => entry.startsWith('jest/')),
          file,
        ).toBe(false)
        expect(ruleCount(result, file, 'max-nested-callbacks'), file).toBe(0)
      }

      for (const file of ['src/conventional.test.js', 'src/conventional.test.ts']) {
        expect(runnerDiagnostics(result, file), file).toEqual([])
        expect(ruleCount(result, file, 'max-nested-callbacks'), file).toBe(0)
      }

      for (const file of ['legacy-other/disabled.js', 'src/ordinary.js', 'src/ordinary.ts']) {
        expect(runnerDiagnostics(result, file), file).toEqual([])
        expect(ruleCount(result, file, 'max-nested-callbacks'), file).toBeGreaterThan(0)
      }
    } finally {
      fixture.remove()
    }
  })

  it('keeps the test exception without leaking disabled runners or module overrides', () => {
    const nestedFile = nestedCallbacks()
    const skippedNested = `${SKIPPED_TEST}${nestedCallbacks()}`

    const disabled = createNativeProject(
      'lumirelle-native-runner-disabled-diagnostics-',
      configSource(`{
  javascript: { overrides: { 'max-nested-callbacks': ['error', { max: 2 }] } },
  typescript: { overrides: { 'max-nested-callbacks': ['error', { max: 2 }] } },
  jest: false,
  vitest: false,
  overrides: {
    jest: { 'jest/no-disabled-tests': 'warn' },
    vitest: { 'vitest/no-disabled-tests': 'warn' },
  },
}`),
      {
        'src/conventional.test.js': skippedNested,
        'src/conventional.test.ts': skippedNested,
        'src/ordinary.js': nestedFile,
        'src/ordinary.ts': nestedFile,
      },
    )
    try {
      const result = lintNativeProject(disabled.directory, ['src'])
      expect(result.status).toBe(1)
      for (const file of ['src/conventional.test.js', 'src/conventional.test.ts']) {
        expect(runnerDiagnostics(result, file), file).toEqual([])
        expect(ruleCount(result, file, 'max-nested-callbacks'), file).toBe(0)
      }
      for (const file of ['src/ordinary.js', 'src/ordinary.ts']) {
        expect(runnerDiagnostics(result, file), file).toEqual([])
        expect(ruleCount(result, file, 'max-nested-callbacks'), file).toBeGreaterThan(0)
      }
    } finally {
      disabled.remove()
    }

    const mixed = createNativeProject(
      'lumirelle-native-runner-mixed-diagnostics-',
      configSource(`{
  javascript: { overrides: { 'max-nested-callbacks': ['error', { max: 2 }] } },
  typescript: { overrides: { 'max-nested-callbacks': ['error', { max: 2 }] } },
  jest: false,
  vitest: {
    files: ['specs/**/*.js'],
    overrides: { 'vitest/require-top-level-describe': 'warn' },
  },
  overrides: {
    jest: { 'jest/require-top-level-describe': 'warn' },
  },
}`),
      {
        'legacy/unconventional.js': skippedNested,
        'specs/unconventional.js': skippedNested,
        'src/conventional.test.js': skippedNested,
        'src/ordinary.js': nestedFile,
      },
    )
    try {
      const result = lintNativeProject(mixed.directory, ['legacy', 'specs', 'src'])
      expect(result.status).toBe(1)

      const specs = runnerDiagnostics(result, 'specs/unconventional.js')
      expect(specs).toContain('vitest/require-top-level-describe:warning')
      expect(specs.some(entry => entry.startsWith('jest/'))).toBe(false)
      expect(ruleCount(result, 'specs/unconventional.js', 'max-nested-callbacks')).toBe(0)

      const conventional = 'src/conventional.test.js'
      expect(runnerDiagnostics(result, conventional)).toEqual([])
      expect(ruleCount(result, conventional, 'max-nested-callbacks')).toBe(0)

      for (const file of ['legacy/unconventional.js', 'src/ordinary.js']) {
        expect(runnerDiagnostics(result, file), file).toEqual([])
        expect(ruleCount(result, file, 'max-nested-callbacks'), file).toBeGreaterThan(0)
      }
    } finally {
      mixed.remove()
    }
  })

  it('detects runners directly and honors explicit switches and option scopes', () => {
    const skippedNested = `${SKIPPED_TEST}${nestedCallbacks()}`
    interface RunnerScenario {
      prefix: string
      manifest: Record<string, unknown>
      options: string
      files: Record<string, string>
      expected: Record<string, { jest: boolean; vitest: boolean; maxNested?: boolean }>
    }
    const scenarios: RunnerScenario[] = [
      {
        prefix: 'lumirelle-native-runner-detect-jest-',
        manifest: {
          name: 'jest-fixture',
          private: true,
          type: 'module',
          devDependencies: { jest: '*' },
        },
        options: '',
        files: { 'src/app.test.js': SKIPPED_TEST },
        expected: { 'src/app.test.js': { jest: true, vitest: false } },
      },
      {
        prefix: 'lumirelle-native-runner-detect-vitest-',
        manifest: {
          name: 'vitest-fixture',
          private: true,
          type: 'module',
          dependencies: { vitest: '*' },
        },
        options: '',
        files: { 'src/app.test.js': SKIPPED_TEST },
        expected: { 'src/app.test.js': { jest: false, vitest: true } },
      },
      {
        prefix: 'lumirelle-native-runner-detect-both-',
        manifest: {
          name: 'both-fixture',
          private: true,
          type: 'module',
          dependencies: { jest: '*', vitest: '*' },
        },
        options: '',
        files: { 'src/app.test.js': SKIPPED_TEST },
        expected: { 'src/app.test.js': { jest: true, vitest: true } },
      },
      {
        prefix: 'lumirelle-native-runner-disable-jest-',
        manifest: {
          name: 'disable-fixture',
          private: true,
          type: 'module',
          dependencies: { jest: '*', vitest: '*' },
        },
        options: '{ jest: false }',
        files: { 'src/app.test.js': SKIPPED_TEST },
        expected: { 'src/app.test.js': { jest: false, vitest: true } },
      },
      {
        prefix: 'lumirelle-native-runner-force-jest-',
        manifest: { name: 'force-fixture', private: true, type: 'module' },
        options: '{ jest: true }',
        files: { 'src/app.test.js': SKIPPED_TEST },
        expected: { 'src/app.test.js': { jest: true, vitest: false } },
      },
      {
        prefix: 'lumirelle-native-runner-vitest-options-',
        manifest: { name: 'options-fixture', private: true, type: 'module' },
        options: `{
  vitest: {
    files: ['specs/**/*.js'],
    overrides: { 'vitest/require-top-level-describe': 'warn' },
  },
}`,
        files: {
          'specs/unconventional.js': skippedNested,
          'src/app.test.js': skippedNested,
          'src/ordinary.js': nestedCallbacks(),
        },
        expected: {
          'specs/unconventional.js': { jest: false, vitest: true, maxNested: false },
          'src/app.test.js': { jest: false, vitest: false, maxNested: false },
          'src/ordinary.js': { jest: false, vitest: false, maxNested: true },
        },
      },
    ]

    for (const scenario of scenarios) {
      const fixture = createNativeProject(
        scenario.prefix,
        configSource(scenario.options),
        scenario.files,
        scenario.manifest,
      )
      try {
        const result = lintNativeProject(fixture.directory, ['specs', 'src'])
        expect(result.status, scenario.prefix).toBe(1)
        for (const [file, expectation] of Object.entries(scenario.expected)) {
          const diagnostics = runnerDiagnostics(result, file)
          expect(
            diagnostics.some(entry => entry.startsWith('jest/')),
            `${scenario.prefix} ${file} jest`,
          ).toBe(expectation.jest)
          expect(
            diagnostics.some(entry => entry.startsWith('vitest/')),
            `${scenario.prefix} ${file} vitest`,
          ).toBe(expectation.vitest)
          if ('maxNested' in expectation) {
            const count = ruleCount(result, file, 'max-nested-callbacks')
            expect(count > 0, `${scenario.prefix} ${file} max-nested`).toBe(expectation.maxNested)
          }
        }
      } finally {
        fixture.remove()
      }
    }
  })
})

function configSource(options: string): string {
  return `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint(${options})
`
}

/** Runner diagnostics for one file as `ruleId:severity` entries. */
function runnerDiagnostics(result: { diagnostics: Diagnostic[] }, file: string): string[] {
  return result.diagnostics
    .filter(
      diagnostic =>
        diagnostic.file === file
        && (diagnostic.ruleId.startsWith('jest/') || diagnostic.ruleId.startsWith('vitest/')),
    )
    .map(diagnostic => `${diagnostic.ruleId}:${diagnostic.severity}`)
}

function ruleCount(result: { diagnostics: Diagnostic[] }, file: string, ruleId: string): number {
  return result.diagnostics.filter(
    diagnostic => diagnostic.file === file && diagnostic.ruleId === ruleId,
  ).length
}

function nestedCallbacks(): string {
  return `function a(callback) {
  return callback()
}
function b(callback) {
  return callback()
}
function c(callback) {
  return callback()
}
function d(callback) {
  return callback()
}
a(() => b(() => c(() => d(() => 1))))
`
}
