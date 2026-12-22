import { describe, expect, it } from 'vitest'
import {
  FORMATTER_FIXTURE_FILES,
  runFormatterGate,
  verifyRepeatedWrite,
} from '../scripts/formatter-gate'

describe('the Oxlint and Oxfmt formatter gate', () => {
  it('includes JS, TS and Vue fixtures with a hex literal and a Vue template', () => {
    const files = Object.keys(FORMATTER_FIXTURE_FILES)
    expect(files.some(file => file.endsWith('.js'))).toBe(true)
    expect(files.some(file => file.endsWith('.ts'))).toBe(true)
    expect(files.some(file => file.endsWith('.vue'))).toBe(true)
    expect(files.some(file => /\b0x[\da-f]+\b/iu.test(FORMATTER_FIXTURE_FILES[file] ?? ''))).toBe(
      true,
    )
    const vue = files.find(file => file.endsWith('.vue'))
    expect(FORMATTER_FIXTURE_FILES[vue!]).toContain('<template>')
  })

  it('converges cleanly and stays byte-identical after each repeated write', async () => {
    const result = runFormatterGate({ keepProject: false })

    expect(result.firstFormatted).not.toEqual(result.initial)
    expect(result.lintFixSecond).toEqual(result.firstFormatted)
    expect(result.formatWriteSecond).toEqual(result.firstFormatted)
    expect(result.finalLint.status).toBe(0)
    expect(result.finalFormat.status).toBe(0)
    expect(result.repeatedLint.status).toBe(0)
    expect(result.repeatedFormat.status).toBe(0)
  })

  it('fails immediately when a repeated lint write rewrites bytes even if format would restore them', () => {
    const baseline = { 'src/Card.vue': 'formatted' }
    const rewritten = { 'src/Card.vue': 'rewritten' }

    expect(() => {
      verifyRepeatedWrite(baseline, rewritten, 'second oxlint --fix')
    }).toThrow(/second oxlint --fix.*Card\.vue/u)
    expect(() => {
      verifyRepeatedWrite(baseline, baseline, 'second oxfmt --write')
    }).not.toThrow()
    expect(() => {
      verifyRepeatedWrite(baseline, rewritten, 'second oxfmt --write')
    }).toThrow(/second oxfmt --write.*Card\.vue/u)
  })
})
