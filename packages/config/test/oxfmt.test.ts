import { expect, test } from 'vitest'
import { oxfmt } from '../src'

test('appends arrays and replaces defaults with a callback over a fresh copy', () => {
  const defaults = oxfmt().ignorePatterns!
  expect(oxfmt({ ignorePatterns: ['local/**'] }).ignorePatterns).toEqual([...defaults, 'local/**'])
  expect(oxfmt({ ignorePatterns: (patterns) => patterns.splice(0, 1) }).ignorePatterns).toEqual(defaults.slice(0, 1))
  expect(oxfmt({ ignorePatterns: () => [] }).ignorePatterns).toEqual([])
  expect(oxfmt({ ignorePatterns: [] }).ignorePatterns).toEqual(defaults)
})

test('returns synchronous Oxfmt defaults with shared exclusions', () => {
  const { ignorePatterns, ...settings } = oxfmt()
  expect(ignorePatterns).toEqual(expect.arrayContaining(['**/.agents', '**/__snapshots__', '**/dist']))
  expect(settings).toEqual({
    printWidth: 120,
    semi: false,
    singleQuote: true,
    experimentalOperatorPosition: 'start',
    sortImports: { partitionByNewline: true, newlinesBetween: false },
    sortTailwindcss: true,
  })
})

test('merges sorting fields and isolates nested settings even when options are reused', () => {
  const options = { printWidth: 80, sortImports: { newlinesBetween: true, internalPattern: ['~/**'] } }
  const first = oxfmt(options)
  if (typeof first.sortImports === 'object') first.sortImports.internalPattern?.push('extra')
  expect(oxfmt(options)).toMatchObject({
    printWidth: 80,
    sortImports: { partitionByNewline: true, newlinesBetween: true, internalPattern: ['~/**'] },
  })
  for (const enabled of [false, true]) {
    expect(oxfmt({ sortImports: enabled }).sortImports).toBe(enabled)
  }
})
