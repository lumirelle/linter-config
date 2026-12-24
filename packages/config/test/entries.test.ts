import { describe, expect, it } from 'vitest'

describe('the public package entry', () => {
  it('loads both factories', async () => {
    const { oxfmt, oxlint } = await import('@lumirelle/linter-config')
    expect(oxfmt()).toBeTypeOf('object')
    await expect(oxlint()).resolves.toBeTypeOf('object')
  })
})
