import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lintNativeWorkspace } from '../../packages/config/test/helpers/native-oxlint'
import { lintStackExample } from '../../playground/stack-harness'
import { resolveStackExample } from '../../playground/stacks'

const FIXTURES = join(import.meta.dirname, '..', 'fixtures', 'stacks')

function lintDiagnosticFixture(stack: string) {
  return lintNativeWorkspace(join(FIXTURES, stack, 'diagnostics'), ['--deny-warnings', 'src'])
}

describe('the Vue Stack example', () => {
  it('detects Vue, TypeScript and Vitest from its manifest', async () => {
    const example = await resolveStackExample('vue')

    expect(example.manifest.dependencies?.vue).toBeDefined()
    expect(example.manifest.devDependencies?.typescript).toBeDefined()
    expect(example.manifest.devDependencies?.vitest).toBeDefined()
  })

  it('lints its clean Vitest suite in the clean example gate', async () => {
    const example = await resolveStackExample('vue')

    const result = lintStackExample(example, ['src/counter.test.ts'])

    expect(result.status).toBe(0)
    expect(result.files).toBe(1)
    expect(result.diagnostics).toEqual([])
  })

  it('narrows Vue rules, preserves typed language checks and restores no-undef in diagnostics', () => {
    const result = lintDiagnosticFixture('vue')

    expect(result.status).toBe(1)
    expect(result.files).toBe(6)
    expect(result.diagnostics.filter(item => item.file === 'src/components/Inside.vue')).toEqual([
      expect.objectContaining({ ruleId: 'vue/no-arrow-functions-in-watch' }),
    ])
    expect(
      result.diagnostics
        .filter(item => item.file === 'src/components/Typed.vue')
        .map(item => item.ruleId),
    ).toEqual([
      'vue/define-props-declaration',
      'vue/require-typed-ref',
      'typescript/no-explicit-any',
    ])
    expect(
      result.diagnostics
        .filter(item => item.file === 'src/admin/Outside.vue')
        .map(item => item.ruleId),
    ).toEqual(['typescript/no-explicit-any', 'no-debugger'])
    expect(result.diagnostics.filter(item => item.file === 'src/legacy/Macro.vue')).toEqual([])
    expect(
      result.diagnostics
        .filter(item => item.file === 'src/legacy/Undefined.vue')
        .map(item => item.ruleId),
    ).toEqual(['no-undef'])
    expect(
      result.diagnostics
        .filter(item => item.file === 'src/sample.test.ts')
        .map(item => item.ruleId),
    ).toEqual(['vitest/no-focused-tests'])
  })
})

describe('the Svelte and Astro Stack examples', () => {
  it('reports violations extracted from Svelte scripts in diagnostics', () => {
    const result = lintDiagnosticFixture('svelte')

    expect(result.status).toBe(1)
    expect(result.files).toBe(1)
    expect(result.diagnostics.map(item => `${item.file}:${item.line}:${item.ruleId}`)).toEqual([
      'src/Extracted.svelte:2:no-debugger',
      'src/Extracted.svelte:3:no-undef',
    ])
  })

  it('reports violations extracted from Astro frontmatter and scripts in diagnostics', () => {
    const result = lintDiagnosticFixture('astro')

    expect(result.status).toBe(1)
    expect(result.files).toBe(1)
    expect(result.diagnostics.map(item => `${item.file}:${item.line}:${item.ruleId}`)).toEqual([
      'src/Page.astro:2:no-debugger',
      'src/Page.astro:6:no-undef',
    ])
  })
})
