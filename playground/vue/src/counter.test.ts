import { describe, expect, it } from 'vitest'
import { increment } from './counter'

describe('counter helper', () => {
  it('adds the default step to the current value', () => {
    expect.hasAssertions()
    expect(increment(1)).toBe(2)
  })
})
