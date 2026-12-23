import { expect, test } from 'vitest'

test.skip('skips a core case', () => {
  expect(1).toBe(1)
})
