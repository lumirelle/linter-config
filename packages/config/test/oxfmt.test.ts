import { assert, describe, expect, it } from 'vitest'
import { oxfmt } from '../src'

describe('the Oxfmt factory', () => {
  it('appends arrays and replaces defaults with a callback over a fresh copy', () => {
    const defaults = oxfmt().ignorePatterns!
    expect(oxfmt({ ignorePatterns: ['local/**'] }).ignorePatterns).toStrictEqual([...defaults, 'local/**'])
    expect(oxfmt({ ignorePatterns: (patterns) => patterns.splice(0, 1) }).ignorePatterns).toStrictEqual(
      defaults.slice(0, 1),
    )
    expect(oxfmt({ ignorePatterns: () => [] }).ignorePatterns).toStrictEqual([])
    expect(oxfmt({ ignorePatterns: [] }).ignorePatterns).toStrictEqual(defaults)
  })

  it('returns synchronous Oxfmt defaults with shared exclusions', () => {
    const { ignorePatterns, ...settings } = oxfmt()
    expect(ignorePatterns).toStrictEqual(expect.arrayContaining(['**/.agents', '**/__snapshots__', '**/dist']))
    expect(settings).toStrictEqual({
      printWidth: 120,
      semi: false,
      singleQuote: true,
      experimentalOperatorPosition: 'start',
      sortImports: { partitionByNewline: true, newlinesBetween: false },
      sortTailwindcss: true,
    })
  })

  it('merges sorting fields and isolates nested settings even when options are reused', () => {
    const options = { printWidth: 80, sortImports: { newlinesBetween: true, internalPattern: ['~/**'] } }
    const first = oxfmt(options)
    assert(typeof first.sortImports === 'object')
    assert(first.sortImports.internalPattern)
    first.sortImports.internalPattern.push('extra')
    expect(oxfmt(options)).toMatchObject({
      printWidth: 80,
      sortImports: { partitionByNewline: true, newlinesBetween: true, internalPattern: ['~/**'] },
    })
  })

  it.each([false, true])('preserves sortImports set to %s', (enabled) => {
    expect(oxfmt({ sortImports: enabled }).sortImports).toBe(enabled)
  })
})
