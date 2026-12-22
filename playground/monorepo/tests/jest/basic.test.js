import { describe, expect, it } from '@jest/globals'

describe('root jest sample', () => {
  it('adds values', () => {
    expect.hasAssertions()
    expect(1 + 1).toBe(2)
  })
})
