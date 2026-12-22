import type { FlatConfigItem } from 'oxlint-flat-config'
import type { Rules } from '../types'
import { conditions, rules as inventory } from '../rules'

function asRules(source: object): Rules {
  return { ...source }
}

/**
 * Approved Vue selections from the single inventory in `../rules.ts`.
 *
 * The JavaScript script-setup baseline applies first, and TypeScript script-setup checks layer on
 * top when the owning component scope enables TypeScript.
 */
export const VUE_RULES: Rules = asRules(inventory.vue)

/** JavaScript script-setup rules applied before optional TypeScript setup checks. */
export const VUE_JAVASCRIPT_SCRIPT_SETUP_RULES: Rules = asRules(
  conditions.vue.javascriptScriptSetup.rules,
)

/** TypeScript script-setup checks layered over the JavaScript setup baseline. */
export const VUE_TYPESCRIPT_SCRIPT_SETUP_RULES: Rules = asRules(
  conditions.vue.typescriptScriptSetup,
)

/** Readonly compiler-macro globals for Vue script-setup scopes. */
export const VUE_SCRIPT_SETUP_GLOBALS: NonNullable<FlatConfigItem['globals']> = {
  ...conditions.vue.javascriptScriptSetup.globals,
}
