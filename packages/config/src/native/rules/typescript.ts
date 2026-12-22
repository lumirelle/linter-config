import type { Rules } from '../types'
import { conditions, rules as inventory } from '../rules'

function asRules(source: object): Rules {
  return { ...source }
}

/**
 * Approved TypeScript selections from the single inventory in `../rules.ts`.
 *
 * Semantic `typescript/*` rules stay selected even when type-aware activation is off so an explicit
 * `--type-aware` run can enable them. Conditional module and type-aware selections are applied
 * after these unconditional rules.
 */
export const TYPESCRIPT_RULES: Rules = asRules(inventory.typescript)

/** ESM-only selections for non-CommonJS projects and explicit typed module extensions. */
export const TYPESCRIPT_ESM_ONLY: Rules = asRules(conditions.typescript.esmOnly)

/** Nonsemantic fallbacks when type-aware mode is off and their retirement when it is on. */
export const TYPESCRIPT_TYPE_AWARE: Record<'off' | 'on', Rules> = {
  off: asRules(conditions.typescript.typeAware.off),
  on: asRules(conditions.typescript.typeAware.on),
}
