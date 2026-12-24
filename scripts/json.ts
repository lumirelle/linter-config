/** Whether `value` is a non-array JSON object. */
export function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Parses JSON and requires the result to satisfy `guard`. */
export function parseJsonChecked<T>(text: string, guard: (value: unknown) => value is T): T {
  const value: unknown = JSON.parse(text)
  if (!guard(value)) {
    throw new Error('Unexpected JSON shape.')
  }
  return value
}
