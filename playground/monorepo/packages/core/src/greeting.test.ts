import { describe, expect, it } from 'vitest'
import { greet } from './greeting.js'

describe('greet function', () => {
  it('greets a person by name', () => {
    expect.hasAssertions()
    expect(greet('world')).toBe('Hello, world!')
  })
})
