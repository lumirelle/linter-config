import { expect, test } from '@jest/globals'

test.skip('skips a cli case', () => {
  expect(1).toBe(1)
})
