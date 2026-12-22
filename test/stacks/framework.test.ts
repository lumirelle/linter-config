import type { OxlintConfig } from 'oxlint'
import { matchesGlob } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  createNativeProject,
  lintNativeProject,
} from '../../packages/config/test/helpers/native-oxlint'
import { loadStackConfig, resolveStackExample } from '../../playground/stacks'

type Rules = NonNullable<OxlintConfig['rules']>

function matches(override: NonNullable<OxlintConfig['overrides']>[number], file: string): boolean {
  const included = (override.files ?? ['**/*']).some(pattern => matchesGlob(file, pattern))
  const excluded = (override.excludeFiles ?? []).some(pattern => matchesGlob(file, pattern))
  return included && !excluded
}

/** Effective rules for one representative file after applying every matching configured override. */
function effectiveRules(config: OxlintConfig, file: string): Rules {
  const rules: Rules = { ...config.rules }
  for (const override of config.overrides ?? []) {
    if (matches(override, file)) {
      Object.assign(rules, override.rules ?? {})
    }
  }
  return rules
}

function ruleIdsFor(
  diagnostics: { file: string; ruleId: string }[],
  file: string,
  prefix?: string,
): string[] {
  return diagnostics
    .filter(diagnostic => diagnostic.file === file)
    .map(diagnostic => diagnostic.ruleId)
    .filter(ruleId => !prefix || ruleId.startsWith(prefix))
}

describe('the React Stack example', () => {
  it('replaces React and accessibility scopes while keeping a custom Jest suite scope', async () => {
    const example = await resolveStackExample('react')
    const config = await loadStackConfig(example)

    const app = effectiveRules(config, 'src/App.tsx')
    expect(app['react/only-export-components']).toBe('error')
    expect(app['react/jsx-key']).toBe('error')
    expect(app['jsx-a11y/alt-text']).toBe('error')
    expect(app['jest/no-focused-tests']).toBeUndefined()
    expect(app['max-nested-callbacks']).toEqual(['error', { max: 3 }])

    const test = effectiveRules(config, 'src/App.test.tsx')
    expect(test['jest/no-focused-tests']).toBe('error')
    expect(test['jest/require-top-level-describe']).toBe('error')
    expect(test['max-nested-callbacks']).toBe('off')

    const outside = effectiveRules(config, 'legacy/Card.tsx')
    expect(outside['react/only-export-components']).toBeUndefined()
    expect(outside['jsx-a11y/alt-text']).toBeUndefined()
    expect(outside['jest/no-focused-tests']).toBeUndefined()
    expect(outside['typescript/no-explicit-any']).toBe('error')
  })

  it('reports accessibility, React and Jest violations only inside the custom scopes', async () => {
    const example = await resolveStackExample('react')
    const config = await loadStackConfig(example)
    const fixture = createNativeProject(
      'lumirelle-example-react-diagnostics-',
      `export default ${JSON.stringify(config)}\n`,
      {
        'outside/a11y-outside.tsx': badImage(),
        'outside/focused.test.tsx': focusedTest('outside case'),
        'src/a11y-bad.tsx': badImage(),
        'src/focused.test.tsx': focusedTest('focused case'),
        'src/list-bad.tsx': badList(),
      },
      example.manifest,
    )

    try {
      const result = lintNativeProject(fixture.directory, ['outside', 'src'])

      expect(result.status).toBe(1)
      expect(ruleIdsFor(result.diagnostics, 'src/a11y-bad.tsx')).toContain('jsx-a11y/alt-text')
      expect(ruleIdsFor(result.diagnostics, 'src/list-bad.tsx')).toContain('react/jsx-key')
      expect(ruleIdsFor(result.diagnostics, 'src/focused.test.tsx')).toContain(
        'jest/no-focused-tests',
      )

      expect(ruleIdsFor(result.diagnostics, 'outside/a11y-outside.tsx', 'jsx-a11y/')).toEqual([])
      expect(ruleIdsFor(result.diagnostics, 'outside/a11y-outside.tsx', 'react/')).toEqual([])
      expect(ruleIdsFor(result.diagnostics, 'outside/focused.test.tsx', 'jest/')).toEqual([])
    } finally {
      fixture.remove()
    }
  })
})

describe('the Next.js Stack example', () => {
  it('allows route exports only at the custom React and Next.js intersection', async () => {
    const example = await resolveStackExample('next')
    const config = await loadStackConfig(example)

    const route = effectiveRules(config, 'app/page.tsx')
    expect(route['react/only-export-components']).toEqual([
      'error',
      {
        allowExportNames: [
          'dynamic',
          'dynamicParams',
          'revalidate',
          'fetchCache',
          'runtime',
          'preferredRegion',
          'maxDuration',
          'generateStaticParams',
          'metadata',
          'generateMetadata',
          'viewport',
          'generateViewport',
          'generateImageMetadata',
          'generateSitemaps',
        ],
      },
    ])
    expect(route['react/jsx-key']).toBe('error')
    expect(route['nextjs/no-img-element']).toBe('error')
    expect(route['jsx-a11y/alt-text']).toBe('error')

    const component = effectiveRules(config, 'app/components/Card.tsx')
    expect(component['react/only-export-components']).toBe('error')
    expect(component['nextjs/no-img-element']).toBe('error')

    const serverModule = effectiveRules(config, 'app/api.ts')
    expect(serverModule['nextjs/no-img-element']).toBe('error')
    expect(serverModule['react/only-export-components']).toBeUndefined()

    const outside = effectiveRules(config, 'outside/app/page.tsx')
    expect(outside['react/only-export-components']).toBeUndefined()
    expect(outside['nextjs/no-img-element']).toBeUndefined()

    const testFile = effectiveRules(config, 'app/page.test.tsx')
    expect(testFile['vitest/no-focused-tests']).toBe('error')
    expect(testFile['max-nested-callbacks']).toBe('off')
  })

  it('reports allowed route exports as clean and ordinary component exports as violations', async () => {
    const example = await resolveStackExample('next')
    const config = await loadStackConfig(example)
    const fixture = createNativeProject(
      'lumirelle-example-next-diagnostics-',
      `export default ${JSON.stringify(config)}\n`,
      {
        'app/allowed/page.tsx': nextRoutePage(),
        'app/components/Card.tsx': ordinaryComponent(),
        'outside/app/page.tsx': nextRoutePage(),
      },
      example.manifest,
    )

    try {
      const result = lintNativeProject(fixture.directory, ['app', 'outside'])

      expect(result.status).toBe(1)
      expect(ruleIdsFor(result.diagnostics, 'app/allowed/page.tsx')).toEqual([])
      expect(ruleIdsFor(result.diagnostics, 'app/components/Card.tsx')).toEqual([
        'react/only-export-components',
      ])
      expect(ruleIdsFor(result.diagnostics, 'outside/app/page.tsx')).toEqual([])
    } finally {
      fixture.remove()
    }
  })
})

function nextRoutePage(): string {
  return `import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = { title: 'Page' }
export const revalidate = 60

export function generateMetadata(): Metadata {
  return { title: 'Page' }
}

export default function Page(): ReactNode {
  return (
    <main>
      <h1>Page</h1>
    </main>
  )
}
`
}

function ordinaryComponent(): string {
  return `import type { ReactNode } from 'react'

export const metadata = { title: 'Component' }

export default function Card(): ReactNode {
  return (
    <section>
      <h2>Card</h2>
    </section>
  )
}
`
}

function badImage(): string {
  return `import type { ReactNode } from 'react'

export default function BadImage(): ReactNode {
  return <img src="/logo.png" />
}
`
}

function badList(): string {
  return `import type { ReactNode } from 'react'

export default function BadList({ items }: { items: string[] }): ReactNode {
  return (
    <ul>
      {items.map(item => (
        <li>{item}</li>
      ))}
    </ul>
  )
}
`
}

function focusedTest(title: string): string {
  return `test.only('${title}', () => {
  expect(true).toBe(true)
})
`
}
