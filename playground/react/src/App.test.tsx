import { describe, expect, it } from '@jest/globals'
import App from './App'

describe('app component', () => {
  it('is a component', () => {
    expect.hasAssertions()
    // Rendering needs `react-dom` and a DOM, which this example deliberately does not install; the
    // Jest suite is here so the explicit custom Jest scope has a target in the tree.
    expect(App).toBeTypeOf('function')
  })
})
