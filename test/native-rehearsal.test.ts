import { describe, expect, it } from 'vitest'
import {
  listExistingOxlintConsumers,
  rehearseExistingConsumers,
  rehearseRepository,
} from '../scripts/rehearsal'

describe('the native repository rehearsal', () => {
  it('lints the repository with the staged native configuration', () => {
    const result = rehearseRepository()

    expect(result.status === 0 || result.status === 1).toBe(true)
    expect(result.files).toBeGreaterThan(150)
  })

  it('lints every existing Oxlint consumer without relying on the public subpaths', () => {
    const consumers = listExistingOxlintConsumers()
    expect(consumers.length).toBeGreaterThan(0)

    const results = rehearseExistingConsumers()
    expect(results.map(result => result.name)).toEqual(consumers.map(consumer => consumer.name))
    for (const result of results) {
      expect(result.status === 0 || result.status === 1, result.name).toBe(true)
      expect(result.files, result.name).toBeGreaterThan(0)
    }
  })
})
