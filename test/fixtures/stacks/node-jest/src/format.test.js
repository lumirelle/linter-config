import { expect, test } from '@jest/globals'

test.skip('skips a case', () => {
  expect(1).toBe(1)
})
