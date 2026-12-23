import { describe, expect, it } from '@jest/globals'
import { welcome } from './index.ts'

describe('welcome function', () => {
  it('welcomes a person by name', () => {
    expect.hasAssertions()
    expect(welcome('world')).toBe('Hello, world! Welcome to the monorepo.')
  })
})
