import type { OxlintConfig } from 'oxlint'
import type { Rules } from '../src/native'
import { describe, expect, it } from 'vitest'
import { createNativeProject, lintNativeProject, STAGED_FACTORY_URL } from './helpers/native-oxlint'

const { default: oxlint } = await import('../dist/native.mjs')

const VUE_MACRO_GLOBALS = {
  defineProps: 'readonly',
  defineEmits: 'readonly',
  defineExpose: 'readonly',
  defineOptions: 'readonly',
  defineSlots: 'readonly',
  defineModel: 'readonly',
  withDefaults: 'readonly',
}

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

describe('native file scopes', () => {
  it('scopes all Vue contributions to replacement files while keeping language baselines', async () => {
    const config = await oxlint({
      javascript: { overrides: { 'no-debugger': 'error' } },
      typescript: { overrides: { 'typescript/no-explicit-any': 'error' } },
      vue: {
        files: ['apps/web/**/*.vue'],
        overrides: { 'vue/no-import-compiler-macros': 'warn' },
      },
    })

    const vueOverride = overrideWith(config, 'vue/define-emits-declaration')
    expect(vueOverride.files).toEqual(['apps/web/**/*.vue'])
    expect(vueOverride.globals).toEqual(VUE_MACRO_GLOBALS)
    expect(vueOverride.rules).toMatchObject({
      'vue/no-import-compiler-macros': 'warn',
      'vue/define-emits-declaration': 'error',
      'vue/define-props-declaration': 'error',
      'vue/require-typed-ref': 'error',
    })

    const jsFiles = overrideWith(config, 'no-debugger').files
    expect(jsFiles).toEqual(
      expect.arrayContaining(['**/*.js', '**/*.jsx', '**/*.mjs', '**/*.cjs', '**/*.vue']),
    )
    expect(jsFiles).not.toContain('**/*.tsx')
    expect(jsFiles).not.toContain('**/*.svelte')
    expect(jsFiles).not.toContain('**/*.astro')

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

    const typescriptVue = (config.overrides ?? []).find(
      override =>
        override.files?.length === 1
        && override.files[0] === 'apps/web/**/*.vue'
        && 'typescript/no-explicit-any' in (override.rules ?? {}),
    )
    expect(typescriptVue?.rules).toMatchObject({ 'typescript/no-explicit-any': 'error' })

    const jsOnly = await oxlint({
      typescript: false,
      vue: { files: ['apps/web/**/*.vue'] },
    })
    const jsVue = overrideWith(jsOnly, 'vue/no-import-compiler-macros')
    expect(jsVue.files).toEqual(['apps/web/**/*.vue'])
    expect(jsVue.rules).not.toHaveProperty('vue/define-emits-declaration')
  })

  it('reports Vue scoped rules and globals only inside the replacement scope', () => {
    const fixture = createNativeProject(
      'lumirelle-native-vue-scope-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  javascript: { overrides: { 'no-debugger': 'error', 'no-undef': 'error' } },
  vue: {
    files: ['web/**/*.vue'],
    overrides: { 'no-var': 'error' },
  },
})
`,
      {
        'admin/Card.vue': vueComponent(),
        'web/Card.vue': vueComponent(),
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['admin', 'web'])
      expect(result.status).toBe(1)
      expect(
        result.diagnostics
          .filter(
            diagnostic =>
              diagnostic.ruleId !== 'import/newline-after-import'
              && diagnostic.ruleId !== 'vars-on-top',
          )
          .map(diagnostic => `${diagnostic.file}:${diagnostic.ruleId}`),
      ).toEqual([
        'admin/Card.vue:no-undef',
        'admin/Card.vue:no-var',
        'admin/Card.vue:no-debugger',
        'web/Card.vue:vue/no-import-compiler-macros',
        'web/Card.vue:vue/valid-define-props',
        'web/Card.vue:no-var',
        'web/Card.vue:no-debugger',
      ])
    } finally {
      fixture.remove()
    }
  })

  it('applies the Next.js route exception only at the React and Next.js intersection', () => {
    const fixture = createNativeProject(
      'lumirelle-native-route-scope-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  react: { files: ['web/**/*.tsx'] },
  nextjs: { files: ['**/site/**/*.tsx'] },
})
`,
      {
        'admin/site/app/page.tsx': routeComponent('metadata'),
        'web/other/app/page.tsx': routeComponent('metadata'),
        'web/site/Card.tsx': routeComponent('helper'),
        'web/site/app/layout.tsx': routeComponent('helper'),
        'web/site/app/nested/page.tsx': routeComponent('helper'),
        'web/site/app/page.tsx': routeComponent('metadata'),
        'web/site/app/route.tsx': routeComponent('helper'),
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['admin', 'web'])
      expect(result.status).toBe(1)
      expect(
        result.diagnostics.map(diagnostic => `${diagnostic.file}:${diagnostic.ruleId}`),
      ).toEqual([
        'web/other/app/page.tsx:react/only-export-components',
        'web/site/app/layout.tsx:react/only-export-components',
        'web/site/app/nested/page.tsx:react/only-export-components',
        'web/site/app/route.tsx:react/only-export-components',
        'web/site/Card.tsx:react/only-export-components',
      ])
    } finally {
      fixture.remove()
    }
  })

  it('disables nested callbacks on conventional tests and each runner replacement scope', () => {
    const fixture = createNativeProject(
      'lumirelle-native-runner-scopes-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  javascript: { overrides: { 'max-nested-callbacks': ['error', { max: 3 }] } },
  jest: {
    files: ['legacy/**/*.js'],
    overrides: { 'no-debugger': 'error' },
  },
  vitest: {
    files: ['specs/**/*.js'],
    overrides: { 'no-var': 'error' },
  },
})
`,
      {
        'legacy/a.js': `debugger\n${nestedCallbacks()}`,
        'specs/a.js': `var old = 1\nconsole.warn(old)\n${nestedCallbacks()}`,
        'src/__tests__/helper.js': nestedCallbacks(),
        'src/a.js': nestedCallbacks(),
        'src/a.test.js': nestedCallbacks(),
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['legacy', 'specs', 'src'])
      expect(result.status).toBe(1)
      expect(
        result.diagnostics
          .filter(diagnostic => diagnostic.ruleId !== 'promise/prefer-await-to-callbacks')
          .map(diagnostic => `${diagnostic.file}:${diagnostic.ruleId}`),
      ).toEqual([
        'legacy/a.js:no-debugger',
        'legacy/a.js:jest/require-hook',
        'specs/a.js:no-var',
        'specs/a.js:vitest/require-hook',
        'specs/a.js:vitest/require-hook',
        'specs/a.js:vitest/require-hook',
        'src/a.js:max-nested-callbacks',
      ])
    } finally {
      fixture.remove()
    }
  })

  it('keeps both active runners on conventional tests until explicitly split', () => {
    const fixture = createNativeProject(
      'lumirelle-native-runner-overlap-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  javascript: { overrides: { 'max-nested-callbacks': ['error', { max: 3 }] } },
  jest: { overrides: { 'no-debugger': 'error' } },
  vitest: { overrides: { 'no-var': 'error' } },
})
`,
      {
        'src/a.js': nestedCallbacks(),
        'src/a.test.js': `var old = 1\ndebugger\nconsole.warn(old)\n${nestedCallbacks()}`,
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      expect(
        result.diagnostics
          .filter(diagnostic => diagnostic.ruleId !== 'promise/prefer-await-to-callbacks')
          .map(diagnostic => `${diagnostic.file}:${diagnostic.ruleId}`),
      ).toEqual([
        'src/a.js:max-nested-callbacks',
        'src/a.test.js:jest/require-hook',
        'src/a.test.js:no-var',
        'src/a.test.js:vitest/require-hook',
        'src/a.test.js:no-debugger',
        'src/a.test.js:jest/require-hook',
        'src/a.test.js:vitest/require-hook',
        'src/a.test.js:jest/require-hook',
        'src/a.test.js:vitest/require-hook',
      ])
    } finally {
      fixture.remove()
    }
  })

  it('uses the jsx alias for scoped accessibility overrides and respects disabled targets', async () => {
    const config = await oxlint({
      jsx: {
        a11y: {
          files: ['web/**/*.tsx'],
          overrides: { 'jsx-a11y/alt-text': 'error' },
        },
      },
      overrides: {
        jsx: {
          'jsx-a11y/alt-text': 'warn',
          'jsx-a11y/anchor-is-valid': 'error',
        },
      },
    })
    const a11y = overrideWith(config, 'jsx-a11y/alt-text')
    expect(a11y.files).toEqual(['web/**/*.tsx'])
    expect(a11y.rules?.['jsx-a11y/alt-text']).toBe('error')
    expect(a11y.rules?.['jsx-a11y/anchor-is-valid']).toBe('error')

    const fixture = createNativeProject(
      'lumirelle-native-a11y-scope-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  jsx: {
    a11y: {
      files: ['web/**/*.tsx'],
      overrides: { 'jsx-a11y/alt-text': 'error' },
    },
  },
  overrides: { jsx: { 'jsx-a11y/alt-text': 'warn' } },
})
`,
      {
        'admin/Card.tsx': `export default function Card() { return <img src="/logo.png" /> }\n`,
        'web/Card.tsx': `export default function Card() { return <img src="/logo.png" /> }\n`,
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['admin', 'web'])
      expect(result.status).toBe(1)
      expect(result.diagnostics).toEqual([
        {
          file: 'web/Card.tsx',
          ruleId: 'jsx-a11y/alt-text',
          severity: 'error',
          line: 1,
          column: 41,
        },
      ])
    } finally {
      fixture.remove()
    }

    const disabled = await oxlint({
      react: false,
      nextjs: true,
      jsx: { a11y: false },
      overrides: {
        jsx: { 'jsx-a11y/alt-text': 'error' },
        react: { 'react/rules-of-hooks': 'error' },
      },
    })
    expect(rulesOf(disabled)['jsx-a11y/alt-text']).toBeUndefined()
    expect(rulesOf(disabled)['react/rules-of-hooks']).toBeUndefined()
    expect(rulesOf(disabled)['react/only-export-components']).toBeUndefined()

    const noNext = await oxlint({ react: true, nextjs: false })
    expect(rulesOf(noNext)['react/only-export-components']).toBe('error')
  })

  it('keeps route exception and module rules inside custom React and Next.js scopes', () => {
    const fixture = createNativeProject(
      'lumirelle-native-route-controls-',
      `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint({
  react: {
    files: ['web/**/*.tsx'],
    overrides: { 'no-control-regex': 'error' },
  },
  nextjs: {
    files: ['**/site/**/*.tsx'],
    overrides: { 'no-bitwise': 'error' },
  },
})
`,
      {
        'admin/Card.tsx': componentWithViolations('Card'),
        'admin/site/app/page.tsx': componentWithViolations('helper'),
        'web/Card.tsx': componentWithViolations('Card'),
        'web/other/app/page.tsx': componentWithViolations('helper'),
        'web/site/Card.tsx': componentWithViolations('helper'),
        'web/site/app/page.tsx': componentWithViolations('metadata'),
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['admin', 'web'])
      expect(
        result.diagnostics.map(diagnostic => `${diagnostic.file}:${diagnostic.ruleId}`),
      ).toEqual([
        'admin/site/app/page.tsx:no-bitwise',
        'web/Card.tsx:no-control-regex',
        'web/Card.tsx:react/only-export-components',
        'web/other/app/page.tsx:no-control-regex',
        'web/other/app/page.tsx:react/only-export-components',
        'web/site/app/page.tsx:no-control-regex',
        'web/site/app/page.tsx:no-bitwise',
        'web/site/Card.tsx:no-control-regex',
        'web/site/Card.tsx:no-bitwise',
        'web/site/Card.tsx:react/only-export-components',
      ])
    } finally {
      fixture.remove()
    }
  })
})

function vueComponent(): string {
  return `<script setup>
import { defineProps } from 'vue'
defineProps()
defineModel()
var local = 1
debugger
</script>
`
}

function routeComponent(exportName: string): string {
  const value = exportName === 'metadata' ? "{ title: 'Page' }" : '1'
  return `export const ${exportName} = ${value}\nexport default function Page() { return <div /> }\n`
}

function componentWithViolations(exportName: string): string {
  const value = exportName === 'metadata' ? "{ title: 'Page' }" : '1'
  return `const control = /\\u001F/\nconst bits = 1 | 2\nexport const ${exportName} = ${value}\nexport default function Page() { return <div>{String(control)}{bits}</div> }\n`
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
