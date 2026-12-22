import { describe, expect, it } from 'vitest'

describe('focused runner', () => {
  it.only('focuses one test case', () => {
    expect.hasAssertions()
    expect(1).toBe(1)
  })
})
