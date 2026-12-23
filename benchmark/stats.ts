export interface SampleStats {
  count: number
  median: number
  p95: number
  min: number
  max: number
  range: number
}

export interface PairedSample {
  value: number
  baseline: number
}

/**
 * Summarizes raw durations with the median, nearest-rank p95 and min/max range.
 *
 * The nearest-rank p95 selects `sorted[ceil(n * 0.95) - 1]`, so a six-sample fresh series
 * reports its maximum and a 24-sample warm series reports its 23rd sorted value.
 */
export function summarize(values: readonly number[]): SampleStats {
  if (values.length === 0) {
    throw new Error('Cannot summarize an empty sample set.')
  }
  for (const value of values) {
    if (!Number.isFinite(value)) {
      throw new TypeError(`Benchmark samples must be finite numbers, received ${value}.`)
    }
  }
  const sorted = values.toSorted((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  const median =
    sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
  const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1]!
  const min = sorted[0]!
  const max = sorted.at(-1)!
  return {
    count: values.length,
    median,
    p95,
    min,
    max,
    range: max - min,
  }
}

/** Computes paired differences (value - baseline) sample-wise, then summarizes them. */
export function summarizePairedDelta(pairs: readonly PairedSample[]): SampleStats {
  return summarize(pairs.map(pair => pair.value - pair.baseline))
}
