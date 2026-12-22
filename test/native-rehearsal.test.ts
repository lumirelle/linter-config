import { describe, expect, it } from 'vitest'
import {
  listOxlintExamples,
  rehearseOxlintExamples,
  rehearseRepository,
} from '../scripts/rehearsal'

describe('the native repository rehearsal', () => {
  it('lints the repository with the native public configuration', () => {
    const result = rehearseRepository()

    expect(result.files).toBeGreaterThan(50)
    expect(result.diagnostics, result.stderr).toBe(0)
    expect(result.status).toBe(0)
  })

  it('lints every surviving Oxlint example through the public Root entry', () => {
    const consumers = listOxlintExamples()
    expect(consumers.length).toBeGreaterThan(0)

    const results = rehearseOxlintExamples()
    expect(results.map(result => result.name)).toEqual(consumers.map(consumer => consumer.name))
    for (const result of results) {
      expect(result.files, result.name).toBeGreaterThan(0)
      expect(result.diagnostics, `${result.name}: ${result.stderr}`).toBe(0)
      expect(result.status, result.name).toBe(0)
    }
  })
})
