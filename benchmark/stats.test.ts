import { describe, expect, it } from 'vitest'
import { summarize, summarizePairedDelta } from './stats'

describe('benchmark summary statistics', () => {
  it('computes the median, nearest-rank p95, range and count for six samples', () => {
    expect(summarize([6, 2, 3, 1, 5, 4])).toEqual({
      count: 6,
      median: 3.5,
      p95: 6,
      min: 1,
      max: 6,
      range: 5,
    })
  })

  it('uses nearest-rank p95 for 24 warm samples', () => {
    const values = Array.from({ length: 24 }, (_, index) => index + 1)
    const stats = summarize(values.toReversed())

    expect(stats.count).toBe(24)
    expect(stats.median).toBe(12.5)
    // ceil(24 * 0.95) = 23, the 23rd sorted value.
    expect(stats.p95).toBe(23)
    expect(stats.range).toBe(23)
  })

  it('computes paired differences sample-wise before taking the median', () => {
    const project = [10, 100, 20, 30, 40, 60]
    const baseline = [100, 100, 100, 100, 0, 0]
    const stats = summarizePairedDelta(
      project.map((value, index) => ({ value, baseline: baseline[index]! })),
    )

    // Median project is 35 and median baseline is 100, but the paired differences
    // [-90, 0, -80, -70, 40, 60] have median -35.
    expect(stats.median).toBe(-35)
    expect(stats.min).toBe(-90)
    expect(stats.max).toBe(60)
  })

  it('rejects empty or non-finite samples', () => {
    expect(() => summarize([])).toThrow(/empty/u)
    expect(() => summarize([1, Number.NaN])).toThrow(/finite/u)
  })
})
