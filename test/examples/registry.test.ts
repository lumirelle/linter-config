import { describe, expect, it } from 'vitest'
import { listExamples, listStacks, resolveExample, resolveStack } from '../../playground/examples'

/** Every surviving Oxlint example, sorted. */
const STACKS = ['nuxt', 'webext']
const EXAMPLE_NAMES = STACKS.map(stack => `oxlint/${stack}`).toSorted()

describe('the example registry', () => {
  it('lists the surviving stacks and examples', async () => {
    expect(await listStacks()).toEqual(STACKS)
    expect(await listExamples()).toEqual(EXAMPLE_NAMES)
  })

  it('resolves a flavor-qualified name and a bare stack name', async () => {
    const example = await resolveExample('oxlint/nuxt')
    expect(example.name).toBe('oxlint/nuxt')
    expect(example.flavor).toBe('oxlint')
    expect(example.stack).toBe('nuxt')
    expect(example.oxlint).toBeDefined()

    const stack = await resolveStack('nuxt')
    expect(stack.map(item => item.name)).toEqual(['oxlint/nuxt'])
  })

  it('rejects unknown names with the registered vocabulary', async () => {
    await expect(resolveExample('eslint/nuxt')).rejects.toThrow(/Valid examples: oxlint\/nuxt/)

    await expect(resolveStack('unknown')).rejects.toThrow(
      'Unknown stack "unknown". Valid stacks: nuxt, webext',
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
