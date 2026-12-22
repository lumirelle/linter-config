import { join } from 'node:path'
import { describe, expect, it } from '@jest/globals'
import { formatLabel } from './format.js'

describe('formatLabel', () => {
  it('joins a label path', () => {
    expect.hasAssertions()
    expect(formatLabel('output', 'world')).toBe(join('output', 'world'))
  })
})
