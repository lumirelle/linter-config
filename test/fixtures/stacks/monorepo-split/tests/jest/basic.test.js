import { expect, test } from '@jest/globals'

test.skip('skips a jest case', () => {
  expect(1).toBe(1)
})
