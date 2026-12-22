/**
 * Adds a step to a counter value.
 *
 * @param value - Current counter value.
 * @param step - Increment to apply.
 * @returns Updated counter value.
 */
export function increment(value: number, step = 1): number {
  return value + step
}
