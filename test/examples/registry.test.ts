import { describe, expect, it } from 'vitest'
import { listExamples, listStacks, resolveExample, resolveStack } from '../../playground/examples'

/** Every surviving Oxlint example, sorted. */
const STACKS = ['next', 'nuxt', 'react', 'vue', 'webext']
const EXAMPLE_NAMES = STACKS.map(stack => `oxlint/${stack}`).toSorted()

describe('the example registry', () => {
  it('lists the surviving stacks and examples', async () => {
    expect(await listStacks()).toEqual(STACKS)
    expect(await listExamples()).toEqual(EXAMPLE_NAMES)
  })

  it('resolves a flavor-qualified name and a bare stack name', async () => {
    const example = await resolveExample('oxlint/next')
    expect(example.name).toBe('oxlint/next')
    expect(example.flavor).toBe('oxlint')
    expect(example.stack).toBe('next')
    expect(example.oxlint).toBeDefined()

    const stack = await resolveStack('next')
    expect(stack.map(item => item.name)).toEqual(['oxlint/next'])
  })

  it('rejects unknown names with the registered vocabulary', async () => {
    await expect(resolveExample('eslint/next')).rejects.toThrow(/Valid examples: oxlint\/next/)

    await expect(resolveStack('unknown')).rejects.toThrow(
      'Unknown stack "unknown". Valid stacks: next, nuxt, react, vue, webext',
    )
  })

  it.each(EXAMPLE_NAMES)(
    '%s loads a native configuration from the public Root entry',
    async name => {
      const example = await resolveExample(name)
      const config = example.oxlint!

      expect(config).toBeTypeOf('object')
      expect(config.categories).toEqual({ correctness: 'off' })
    },
  )
})
