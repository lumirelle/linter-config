import { describe, expect, it } from 'vitest'
import type { RuleConfig, Rules } from '../src'
import { oxlint } from '../src'
import { conditions, rules as inventory } from '../src/oxlint/rules'
import { configSource, effectiveRules } from './helpers/effective-config'
import { createNativeProject, lintNativeProject, ruleIdsFor as diagnosticsFor } from './helpers/native-oxlint'

const FRAMEWORK_PREFIXES = ['jsx-a11y/', 'react/', 'react-perf/', 'nextjs/']
const FRAMEWORK_DIAGNOSTIC_PREFIXES = ['jsx-a11y/', 'react/', 'react-perf/', 'next/']

/** Only the rule IDs owned by the JSX accessibility, React and Next.js modules. */
function frameworkRulesOf(rules: Rules): Rules {
  return Object.fromEntries(
    Object.entries(rules).filter(([ruleId]) => FRAMEWORK_PREFIXES.some((prefix) => ruleId.startsWith(prefix))),
  )
}

interface ExpectedActivation {
  a11y?: boolean
  react?: boolean
  nextjs?: boolean
  route?: boolean
}

/** The approved draft selections that must be effective for one file. */
function expectedRules(activation: ExpectedActivation): Rules {
  const rules: Rules = {}
  if (activation.a11y) {
    Object.assign(rules, inventory['jsx-a11y'])
  }
  if (activation.react) {
    Object.assign(rules, inventory.react)
  }
  if (activation.nextjs) {
    Object.assign(rules, inventory.nextjs)
  }
  if (activation.react && activation.nextjs && activation.route) {
    Object.assign(rules, conditions.react.nextjsRouteFiles)
  }
  return rules
}

describe('native framework rule inventory', () => {
  it('integrates exact approved draft selections for each representative file', async () => {
    const config = await oxlint({ react: true, nextjs: true, jsx: { a11y: true } })

    expect(frameworkRulesOf(effectiveRules(config, 'src/Card.tsx'))).toStrictEqual(
      expectedRules({ a11y: true, react: true, nextjs: true }),
    )
    expect(frameworkRulesOf(effectiveRules(config, 'src/app/page.tsx'))).toStrictEqual(
      expectedRules({ a11y: true, react: true, nextjs: true, route: true }),
    )
    expect(frameworkRulesOf(effectiveRules(config, 'src/app/page.jsx'))).toStrictEqual(
      expectedRules({ a11y: true, react: true, nextjs: true, route: true }),
    )
    expect(frameworkRulesOf(effectiveRules(config, 'src/app/helper.tsx'))).toStrictEqual(
      expectedRules({ a11y: true, react: true, nextjs: true }),
    )
    expect(frameworkRulesOf(effectiveRules(config, 'src/Card.js'))).toStrictEqual(expectedRules({ nextjs: true }))
  })

  it('forces accessibility without a framework and keeps disabled targets empty', async () => {
    const a11yOnly = await oxlint({ jsx: { a11y: true } })
    expect(frameworkRulesOf(effectiveRules(a11yOnly, 'src/Card.tsx'))).toStrictEqual(expectedRules({ a11y: true }))
    expect(frameworkRulesOf(effectiveRules(a11yOnly, 'src/Card.js'))).toStrictEqual({})

    const disabled = await oxlint({
      jsx: false,
      react: false,
      nextjs: false,
      overrides: {
        jsx: { 'jsx-a11y/alt-text': 'warn' },
        react: { 'react/jsx-key': 'warn' },
        nextjs: { 'nextjs/no-img-element': 'warn' },
      },
    })
    expect(frameworkRulesOf(effectiveRules(disabled, 'src/Card.tsx'))).toStrictEqual({})
  })

  it('replaces block scopes and confines the route exception to the intersection', async () => {
    const config = await oxlint({
      jsx: { a11y: { files: ['a11y/**/*.tsx'] } },
      react: { files: ['web/**/*.tsx'] },
      nextjs: { files: ['**/site/**/*.tsx'] },
    })

    expect(frameworkRulesOf(effectiveRules(config, 'a11y/Card.tsx'))).toStrictEqual(expectedRules({ a11y: true }))
    expect(frameworkRulesOf(effectiveRules(config, 'web/Card.tsx'))).toStrictEqual(expectedRules({ react: true }))
    expect(frameworkRulesOf(effectiveRules(config, 'admin/site/Card.tsx'))).toStrictEqual(
      expectedRules({ nextjs: true }),
    )
    expect(frameworkRulesOf(effectiveRules(config, 'other/Card.tsx'))).toStrictEqual({})

    expect(frameworkRulesOf(effectiveRules(config, 'web/site/Card.tsx'))).toStrictEqual(
      expectedRules({ react: true, nextjs: true }),
    )
    expect(frameworkRulesOf(effectiveRules(config, 'web/site/app/page.tsx'))).toStrictEqual(
      expectedRules({ react: true, nextjs: true, route: true }),
    )
    expect(frameworkRulesOf(effectiveRules(config, 'web/other/app/page.tsx'))).toStrictEqual(
      expectedRules({ react: true }),
    )
    expect(frameworkRulesOf(effectiveRules(config, 'admin/site/app/page.tsx'))).toStrictEqual(
      expectedRules({ nextjs: true }),
    )
    expect(frameworkRulesOf(effectiveRules(config, 'other/app/page.tsx'))).toStrictEqual({})
  })

  it('applies global and module framework overrides including the jsx alias within scopes', async () => {
    const config = await oxlint({
      jsx: {
        a11y: {
          files: ['web/**/*.tsx'],
          overrides: { 'jsx-a11y/alt-text': 'warn' },
        },
      },
      react: {
        files: ['web/**/*.tsx'],
        overrides: { 'react/jsx-key': 'warn' },
      },
      nextjs: {
        files: ['web/**/*.tsx'],
        overrides: { 'nextjs/no-img-element': 'warn' },
      },
      overrides: {
        jsx: {
          'jsx-a11y/alt-text': 'off',
          'jsx-a11y/anchor-is-valid': 'warn',
        },
        react: {
          'react/jsx-key': 'off',
          'react/rules-of-hooks': 'warn',
        },
        nextjs: {
          'nextjs/no-img-element': 'off',
          'nextjs/no-html-link-for-pages': 'warn',
        },
      },
    })

    const inside = frameworkRulesOf(effectiveRules(config, 'web/Card.tsx'))
    expect(inside['jsx-a11y/alt-text']).toBe('warn')
    expect(inside['jsx-a11y/anchor-is-valid']).toBe('warn')
    expect(inside['react/jsx-key']).toBe('warn')
    expect(inside['react/rules-of-hooks']).toBe('warn')
    expect(inside['nextjs/no-img-element']).toBe('warn')
    expect(inside['nextjs/no-html-link-for-pages']).toBe('warn')
    expect(frameworkRulesOf(effectiveRules(config, 'other/Card.tsx'))).toStrictEqual({})
  })

  it('keeps custom react/jsx-filename-extension options through block overrides', async () => {
    const options: RuleConfig = ['error', { extensions: ['jsx'] }]
    const config = await oxlint({
      react: {
        files: ['web/**/*.tsx', 'web/**/*.jsx'],
        overrides: { 'react/jsx-filename-extension': options },
      },
    })
    const inside = frameworkRulesOf(effectiveRules(config, 'web/Card.tsx'))
    expect(inside['react/jsx-filename-extension']).toStrictEqual(options)
    expect(inside['react/jsx-key']).toStrictEqual(inventory.react['react/jsx-key'])
  })
})

describe('native framework diagnostics in Oxlint 1.98', () => {
  it('reports positive and negative fixtures for every framework plugin', () => {
    const fixture = createNativeProject(
      'lumirelle-native-framework-fixtures-',
      configSource(`{ react: true, nextjs: true, jsx: { a11y: true } }`),
      {
        'src/a11y-bad.tsx': `export function Bad() { return <img src="/logo.png" /> }\n`,
        'src/a11y-good.tsx': `export function Good() { return <img src="/logo.png" alt="Logo" /> }\n`,
        'src/next-bad.tsx': `export function NextBad() { return <img src="/logo.png" alt="Logo" /> }\n`,
        'src/next-good.tsx': `export function NextGood() { return <div>ok</div> }\n`,
        'src/perf-bad.tsx': `export function PerfBad() {\n  const handleClick = () => {}\n  return <button type="button" onClick={handleClick}>Click</button>\n}\n`,
        'src/perf-good.tsx': `function handleClick() {\n  console.warn('click')\n}\nexport function PerfGood() {\n  return <button type="button" onClick={handleClick}>Click</button>\n}\n`,
        'src/react-bad.tsx': `export function BadList({ items }: { items: string[] }) { return <ul>{items.map(item => <li>{item}</li>)}</ul> }\n`,
        'src/react-good.tsx': `export function GoodList({ items }: { items: string[] }) { return <ul>{items.map(item => <li key={item}>{item}</li>)}</ul> }\n`,
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      expect(diagnosticsFor(result, 'src/a11y-bad.tsx')).toContain('jsx-a11y/alt-text')
      expect(diagnosticsFor(result, 'src/a11y-good.tsx').filter((rule) => rule.startsWith('jsx-a11y/'))).toStrictEqual(
        [],
      )
      expect(diagnosticsFor(result, 'src/react-bad.tsx')).toContain('react/jsx-key')
      expect(diagnosticsFor(result, 'src/react-good.tsx')).toStrictEqual([])
      expect(diagnosticsFor(result, 'src/perf-bad.tsx')).toContain('react-perf/jsx-no-new-function-as-prop')
      expect(diagnosticsFor(result, 'src/perf-good.tsx')).toStrictEqual([])
      expect(diagnosticsFor(result, 'src/next-bad.tsx')).toContain('next/no-img-element')
      expect(diagnosticsFor(result, 'src/next-good.tsx').filter((rule) => rule.startsWith('next/'))).toStrictEqual([])
    } finally {
      fixture.remove()
    }
  })

  it('honors custom react/jsx-filename-extension options', () => {
    const fixture = createNativeProject(
      'lumirelle-native-framework-options-',
      configSource(`{
  react: {
    files: ['src/**/*.{tsx,jsx}'],
    overrides: { 'react/jsx-filename-extension': ['error', { extensions: ['jsx'] }] },
  },
}`),
      {
        'src/Component.jsx': `export function Component() { return <div>ok</div> }\n`,
        'src/Component.tsx': `export function Component() { return <div>ok</div> }\n`,
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      expect(
        diagnosticsFor(result, 'src/Component.tsx').filter((rule) => rule === 'react/jsx-filename-extension'),
      ).toStrictEqual(['react/jsx-filename-extension'])
      expect(
        diagnosticsFor(result, 'src/Component.jsx').filter((rule) => rule === 'react/jsx-filename-extension'),
      ).toStrictEqual([])
    } finally {
      fixture.remove()
    }
  })

  it('preserves the route export exception only inside the React and Next.js intersection', () => {
    const metadataRoute = `export const metadata = { title: 'Page' }\nexport default function Page() { return <div /> }\n`
    const helperRoute = `export const helper = 1\nexport default function Page() { return <div /> }\n`
    const fixture = createNativeProject(
      'lumirelle-native-framework-routes-',
      configSource(`{
  react: { files: ['web/**/*.tsx'] },
  nextjs: { files: ['**/site/**/*.tsx'] },
}`),
      {
        'admin/site/app/page.tsx': metadataRoute,
        'other/app/page.tsx': metadataRoute,
        'web/other/app/page.tsx': metadataRoute,
        'web/site/Card.tsx': metadataRoute,
        'web/site/app/about/page.tsx': helperRoute,
        'web/site/app/dashboard/page.tsx': metadataRoute,
        'web/site/app/helper.tsx': metadataRoute,
        'web/site/app/page.tsx': metadataRoute,
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['admin', 'other', 'web'])
      expect(result.status).toBe(1)
      expect(
        result.diagnostics.map((diagnostic) => `${diagnostic.file}:${diagnostic.ruleId}`).toSorted(),
      ).toStrictEqual(
        [
          'web/other/app/page.tsx:react/only-export-components',
          'web/site/Card.tsx:react/only-export-components',
          'web/site/app/about/page.tsx:react/only-export-components',
          'web/site/app/helper.tsx:react/only-export-components',
        ].toSorted(),
      )
    } finally {
      fixture.remove()
    }
  })

  it('reports module and global framework overrides only inside replacement scopes', () => {
    const component = `export function Card({ items }: { items: string[] }) { return <ul>{items.map(item => <li><img src="/x.png" />{item}</li>)}</ul> }\n`
    const fixture = createNativeProject(
      'lumirelle-native-framework-overrides-',
      configSource(`{
  jsx: {
    a11y: {
      files: ['web/**/*.tsx'],
      overrides: { 'jsx-a11y/alt-text': 'warn' },
    },
  },
  react: {
    files: ['web/**/*.tsx'],
    overrides: { 'react/jsx-key': 'warn' },
  },
  nextjs: {
    files: ['web/**/*.tsx'],
    overrides: { 'nextjs/no-img-element': 'off' },
  },
  overrides: {
    jsx: { 'jsx-a11y/alt-text': 'error' },
    react: { 'react/jsx-key': 'error' },
    nextjs: { 'nextjs/no-img-element': 'warn' },
  },
}`),
      {
        'other/Card.tsx': component,
        'web/Card.tsx': component,
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['other', 'web'])
      expect(result.status).toBe(0)
      expect(result.diagnostics).toStrictEqual([
        {
          file: 'web/Card.tsx',
          ruleId: 'react/jsx-key',
          severity: 'warning',
          line: 1,
          column: 74,
        },
        {
          file: 'web/Card.tsx',
          ruleId: 'jsx-a11y/alt-text',
          severity: 'warning',
          line: 1,
          column: 90,
        },
      ])
    } finally {
      fixture.remove()
    }
  })

  it('detects frameworks, follows accessibility and honors jsx disablement', () => {
    const component = `export function Card({ items }: { items: string[] }) { return <ul>{items.map(item => <li><img src="/x.png" />{item}</li>)}</ul> }\n`
    const cases = [
      {
        prefix: 'lumirelle-native-framework-detect-',
        options: '',
        manifest: {
          name: 'react-app',
          private: true,
          type: 'module',
          dependencies: { react: '*' },
        },
        expected: ['jsx-a11y/alt-text', 'react/jsx-key'],
      },
      {
        prefix: 'lumirelle-native-framework-vue-a11y-',
        options: '',
        manifest: { name: 'vue-app', private: true, type: 'module', dependencies: { vue: '*' } },
        expected: ['jsx-a11y/alt-text'],
      },
      {
        prefix: 'lumirelle-native-framework-no-jsx-',
        options: `{ jsx: false }`,
        manifest: {
          name: 'react-app',
          private: true,
          type: 'module',
          dependencies: { react: '*' },
        },
        expected: ['react/jsx-key'],
      },
      {
        prefix: 'lumirelle-native-framework-a11y-only-',
        options: `{ jsx: { a11y: true } }`,
        manifest: { name: 'plain-app', private: true, type: 'module' },
        expected: ['jsx-a11y/alt-text'],
      },
      {
        prefix: 'lumirelle-native-framework-react-off-',
        options: `{ react: false, jsx: false }`,
        manifest: {
          name: 'react-app',
          private: true,
          type: 'module',
          dependencies: { react: '*' },
        },
        expected: [],
      },
    ] as const

    for (const scenario of cases) {
      const fixture = createNativeProject(
        scenario.prefix,
        configSource(scenario.options),
        { 'src/Card.tsx': component },
        scenario.manifest,
      )
      try {
        const result = lintNativeProject(fixture.directory, ['src'])
        const framework = result.diagnostics
          .map((diagnostic) => diagnostic.ruleId)
          .filter((ruleId) => FRAMEWORK_DIAGNOSTIC_PREFIXES.some((prefix) => ruleId.startsWith(prefix)))
          .toSorted()
        expect(framework).toStrictEqual([...scenario.expected].toSorted())
      } finally {
        fixture.remove()
      }
    }
  })
})
