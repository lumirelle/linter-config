import type { Rules } from './types'
import { conditions, rules as inventory } from './rules'

function asRules(source: object): Rules {
  return { ...source }
}

/**
 * Approved JSX accessibility, React (including React performance) and Next.js selections from the
 * single inventory in `./rules.ts`.
 */
export const FRAMEWORK_RULES: Record<'jsx-a11y' | 'react' | 'nextjs', Rules> = {
  'jsx-a11y': asRules(inventory['jsx-a11y']),
  'react': asRules(inventory.react),
  'nextjs': asRules(inventory.nextjs),
}

/** Approved `conditions.react.nextjsRouteFiles` selection for Next.js route export exceptions. */
export const REACT_NEXTJS_ROUTE_RULES: Rules = asRules(conditions.react.nextjsRouteFiles)
