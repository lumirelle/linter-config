import { describe, expect, it } from 'vitest'
import { ARM_NAMES, FRESH_ROUNDS, ORDERS, WARM_ROUNDS, orderForRound, ordersForRounds } from './schedule'

function permutations<T>(values: readonly T[]): T[][] {
  if (values.length <= 1) {
    return [[...values]]
  }
  const result: T[][] = []
  for (const [index, value] of values.entries()) {
    const remaining = [...values.slice(0, index), ...values.slice(index + 1)]
    for (const rest of permutations(remaining)) {
      result.push([value, ...rest])
    }
  }
  return result
}

function sortedOrders(orders: readonly (readonly string[])[]): readonly (readonly string[])[] {
  return orders.toSorted((left, right) => left.join('-').localeCompare(right.join('-')))
}

describe('benchmark rotation and repetition schedule', () => {
  it('rotates every one of the six arm orders exactly once in fresh rounds', () => {
    expect(FRESH_ROUNDS).toBe(6)
    expect(ORDERS).toHaveLength(6)
    expect(new Set(ORDERS.map((order) => order.join('-'))).size).toBe(6)
    expect(sortedOrders(ORDERS)).toStrictEqual(sortedOrders(permutations(ARM_NAMES)))
    expect(sortedOrders(ordersForRounds(FRESH_ROUNDS))).toStrictEqual(sortedOrders(ORDERS))
  })

  it('uses every arm order four times across 24 warm rounds', () => {
    expect(WARM_ROUNDS).toBe(24)
    const orders = ordersForRounds(WARM_ROUNDS)
    const counts = new Map(ORDERS.map((order) => [order.join('-'), 0]))
    for (const order of orders) {
      const key = order.join('-')
      counts.set(key, counts.get(key)! + 1)
      expect([...order].toSorted()).toStrictEqual([...ARM_NAMES].toSorted())
    }
    expect([...counts.values()]).toStrictEqual([4, 4, 4, 4, 4, 4])
  })

  it('wraps the rotation by round index', () => {
    expect(orderForRound(0)).toStrictEqual(ORDERS[0])
    expect(orderForRound(5)).toStrictEqual(ORDERS[5])
    expect(orderForRound(6)).toStrictEqual(ORDERS[0])
    expect(orderForRound(23)).toStrictEqual(ORDERS[5])
  })
})
