import type { Rules } from '../types'

/** Copies a readonly inventory slice into the mutable rule map shape Oxlint accepts. */
export function asRules(source: object): Rules {
  return { ...source }
}
