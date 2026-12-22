import { expect, test } from 'vitest'

test.skip('skips a vitest case', () => {
  expect(1).toBe(1)
})
