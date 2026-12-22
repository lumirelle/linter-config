import { describe, expect, it } from 'vitest'
import { parseRecord } from './parse'

describe('parseRecord function', () => {
  it('keeps the string fields of an untrusted payload', () => {
    expect.hasAssertions()
    expect(parseRecord({ count: 2, name: 'world' })).toStrictEqual({ name: 'world' })
  })

  it('rejects a payload that is not an object', () => {
    expect.hasAssertions()
    expect(() => parseRecord('world')).toThrow(TypeError)
  })
})
