import type { OxlintConfig } from 'oxlint'
import type { Rules } from '../src/native'
import { minimatch } from 'minimatch'
import { describe, expect, it } from 'vitest'
import { createNativeProject, lintNativeProject, STAGED_FACTORY_URL } from './helpers/native-oxlint'

const { default: oxlint } = await import('../dist/native.mjs')

function matches(pattern: string, file: string): boolean {
  return minimatch(file, pattern, { dot: true })
}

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

function configSource(options: string): string {
  return `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint(${options})
`
}

function diagnosticsFor(
  result: { diagnostics: Array<{ file: string; ruleId: string; line: number }> },
  file: string,
): Array<{ file: string; ruleId: string; line: number }> {
  return result.diagnostics.filter(diagnostic => diagnostic.file === file)
}

function descriptions(
  result: { diagnostics: Array<{ file: string; ruleId: string; line: number }> },
  file: string,
): string[] {
  return diagnosticsFor(result, file).map(diagnostic => `${diagnostic.line}:${diagnostic.ruleId}`)
}

const SVELTE_FILES = {
  'src/Clean.svelte': `<script>
const value = 1
console.warn(value)
</script>
<p>{value}</p>
`,
  'src/Plain.svelte': `<script>
debugger
missingName()
</script>
<p>ok</p>
`,
  'src/Typed.svelte': `<script lang="ts">
const value: any = 1
debugger
missingName()
</script>
<p>{value}</p>
`,
}

const ASTRO_FILES = {
  'src/Clean.astro': `---
const value = 1
console.warn(value)
---
<p>{value}</p>
<script>
console.warn('script')
</script>
`,
  'src/Typed.astro': `---
const value: any = 1
debugger
---
<p>{value}</p>
<script>
debugger
missingName()
</script>
`,
}

describe('native component properties', () => {
  it('keeps Svelte and Astro files on the independent TypeScript baseline', async () => {
    const config = await oxlint({
      vue: true,
      typescript: true,
    })
    for (const file of ['src/Card.svelte', 'src/Card.astro']) {
      const rules = effectiveRules(config, file)
      expect(Object.keys(rules).filter(rule => rule.startsWith('vue/'))).toEqual([])
      expect(rules['typescript/no-explicit-any']).toBe('error')
      expect(rules['no-debugger']).toBe('error')
      expect(rules['no-undef']).toBeUndefined()
    }
    const globalScopes = (config.overrides ?? []).filter(override => override.globals !== undefined)
    expect(globalScopes.map(override => override.files)).toEqual([['**/*.vue']])
  })
})

describe('svelte and Astro diagnostics in real Oxlint 1.98 fixtures', () => {
  it('lints extracted scripts and Astro frontmatter with the TypeScript baseline', () => {
    const fixture = createNativeProject(
      'lumirelle-native-components-ts-',
      configSource('{}'),
      { ...SVELTE_FILES, ...ASTRO_FILES },
      {
        name: 'components-ts-fixture',
        private: true,
        type: 'module',
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      expect(result.files).toBe(5)
      expect(diagnosticsFor(result, 'src/Clean.svelte')).toEqual([])
      expect(diagnosticsFor(result, 'src/Clean.astro')).toEqual([])
      expect(descriptions(result, 'src/Plain.svelte')).toEqual(['2:no-debugger'])
      expect(descriptions(result, 'src/Typed.svelte')).toEqual([
        '2:typescript/no-explicit-any',
        '3:no-debugger',
      ])
      expect(descriptions(result, 'src/Typed.astro')).toEqual([
        '2:typescript/no-explicit-any',
        '3:no-debugger',
        '7:no-debugger',
      ])
      for (const file of ['src/Clean.svelte', 'src/Plain.svelte', 'src/Typed.svelte']) {
        expect(
          result.diagnostics.filter(item => item.file === file && item.ruleId.startsWith('vue/')),
        ).toEqual([])
      }
    } finally {
      fixture.remove()
    }
  })

  it('falls back to JavaScript rules on extracted scripts and frontmatter when TypeScript is disabled', () => {
    const fixture = createNativeProject(
      'lumirelle-native-components-js-',
      configSource('{ typescript: false }'),
      { ...SVELTE_FILES, ...ASTRO_FILES },
      {
        name: 'components-js-fixture',
        private: true,
        type: 'module',
        devDependencies: { typescript: '*' },
      },
    )
    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      expect(result.files).toBe(5)
      expect(diagnosticsFor(result, 'src/Clean.svelte')).toEqual([])
      expect(diagnosticsFor(result, 'src/Clean.astro')).toEqual([])
      expect(descriptions(result, 'src/Plain.svelte')).toEqual(['2:no-debugger', '3:no-undef'])
      expect(descriptions(result, 'src/Typed.svelte')).toEqual(['3:no-debugger', '4:no-undef'])
      for (const file of ['src/Plain.svelte', 'src/Typed.svelte', 'src/Typed.astro']) {
        expect(
          result.diagnostics.filter(
            item => item.file === file && item.ruleId === 'typescript/no-explicit-any',
          ),
        ).toEqual([])
      }
      expect(descriptions(result, 'src/Typed.astro')).toEqual([
        '3:no-debugger',
        '7:no-debugger',
        '8:no-undef',
      ])
    } finally {
      fixture.remove()
    }
  })
})
