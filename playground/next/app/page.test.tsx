import { describe, expect, it } from 'vitest'
import Page from './page'

describe('page component', () => {
  it('is a component', () => {
    expect.hasAssertions()
    // Rendering needs `next` and a DOM, which this example deliberately does not install; the
    // Vitest suite is detected from the manifest and lints the App Router tree.
    expect(Page).toBeTypeOf('function')
  })
})
