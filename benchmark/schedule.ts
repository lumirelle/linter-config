/** The three default comparison arms, in canonical order. */
export const ARM_NAMES = ['default', 'empty', 'project'] as const

export type Arm = (typeof ARM_NAMES)[number]

/** Six fresh observations per arm, one for each rotation order. */
export const FRESH_ROUNDS = 6

/** Warm observations per arm after one excluded prime run per arm. */
export const WARM_ROUNDS = 24

/** Excluded warm priming runs per arm before the 24 warm rounds. */
export const PRIME_RUNS_PER_ARM = 1

/**
 * All six arm orders. Every order is used once per fresh series and four times per warm series.
 */
export const ORDERS: readonly (readonly Arm[])[] = [
  ['default', 'empty', 'project'],
  ['empty', 'project', 'default'],
  ['project', 'default', 'empty'],
  ['project', 'empty', 'default'],
  ['empty', 'default', 'project'],
  ['default', 'project', 'empty'],
]

/** Returns the arm order for a zero-based round index, wrapping across the six orders. */
export function orderForRound(
  round: number,
  orders: readonly (readonly Arm[])[] = ORDERS,
): readonly Arm[] {
  if (!Number.isInteger(round) || round < 0) {
    throw new Error(`Round index must be a non-negative integer, received ${round}.`)
  }
  return orders[round % orders.length]!
}

/** Returns the arm order for every round in a series. */
export function ordersForRounds(
  rounds: number,
  orders: readonly (readonly Arm[])[] = ORDERS,
): readonly (readonly Arm[])[] {
  if (!Number.isInteger(rounds) || rounds < 0) {
    throw new Error(`Round count must be a non-negative integer, received ${rounds}.`)
  }
  return Array.from({ length: rounds }, (_, round) => orderForRound(round, orders))
}
