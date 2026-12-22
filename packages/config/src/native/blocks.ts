import type { FlatConfigItem } from 'oxlint-flat-config'
import type { ProjectContext } from './project'
import type { BlockName, ModuleOptions, OxlintOptions, Rules } from './types'
import { globalIgnores } from 'oxlint-flat-config'
import { jsxA11yOptions, moduleOptions, resolveActivation } from './activation'
import { FRAMEWORK_RULES, REACT_NEXTJS_ROUTE_RULES } from './framework-rules'
import { resolveIgnores } from './ignores'
import { base, conditions, rules as inventory } from './rules'
import { TYPESCRIPT_ESM_ONLY, TYPESCRIPT_RULES, TYPESCRIPT_TYPE_AWARE } from './rules/typescript'

/**
 * Staged native blocks.
 *
 * Project-relative detection, file scopes, ignores, overrides, JavaScript and Node baselines,
 * framework rule sets, the TypeScript baseline and runner inventories are in place. Remaining
 * semantic and component inventories arrive with #71 and #73. Named block shapes, activation,
 * replacement file scopes, override precedence, conditional scopes and Composer addressability
 * stay in place.
 */

const PROGRAM_FILES = ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue,svelte,astro}']
const JS_FILES = ['**/*.{js,jsx,mjs,cjs}']
const TYPED_FILES = ['**/*.{ts,tsx,mts,cts,svelte,astro}']
const TS_ESM_FILES = ['**/*.{ts,tsx,mts}']
const TS_COMMONJS_ESM_FILES = ['**/*.mts']
const JSX_FILES = ['**/*.{jsx,tsx}']
const VUE_FILES = ['**/*.vue']
const NEXT_FILES = ['**/*.{js,jsx,ts,tsx}']
const ROUTE_FILES = ['**/app/**/{page,layout,route}.{jsx,tsx}']
const TEST_FILES = ['**/__tests__/**/*', '**/*.{test,spec}.{js,mjs,cjs,jsx,ts,mts,cts,tsx}']

/** Ambiguous JS/JSX files are CommonJS only when the manifest declares CommonJS. */
function moduleKindOf(project: ProjectContext): 'module' | 'commonjs' {
  return project.manifest.type === 'commonjs' ? 'commonjs' : 'module'
}

function esmOnlyFiles(kind: 'module' | 'commonjs'): string[] {
  return kind === 'module' ? ['**/*.{js,jsx,mjs}'] : ['**/*.mjs']
}

function commonjsOnlyFiles(kind: 'module' | 'commonjs'): string[] {
  return kind === 'module' ? ['**/*.{cjs,cts}'] : ['**/*.{cjs,cts,js,jsx,ts,tsx}']
}

/** Copies inventory entries into the mutable rule map shape Oxlint accepts. */
function inventoryRules(...sources: object[]): Rules {
  return Object.assign({}, ...sources) as Rules
}

// Conditional contributions already owned by file scopes.
const TEST_EXCEPTION_RULES: Rules = inventoryRules(conditions.tests.rules)
const VUE_SCRIPT_SETUP_RULES: Rules = inventoryRules(conditions.vue.javascriptScriptSetup.rules)
const VUE_TYPESCRIPT_SCRIPT_SETUP_RULES: Rules = inventoryRules(
  conditions.vue.typescriptScriptSetup,
)
const VUE_SCRIPT_SETUP_GLOBALS: NonNullable<FlatConfigItem['globals']> = {
  ...conditions.vue.javascriptScriptSetup.globals,
}

function mergedRules(
  options: OxlintOptions,
  key: BlockName,
  blockOptions: ModuleOptions | undefined,
  typeAwareOverrides?: Rules,
  defaults: Rules = {},
): Rules {
  return {
    ...defaults,
    ...options.overrides?.[key],
    ...blockOptions?.overrides,
    ...typeAwareOverrides,
  }
}

/** Selects the JavaScript conditional rules from the approved inventory. */
function javascriptConditionRules(typeAwareMode: boolean): Rules {
  return inventoryRules(
    inventory.javascript,
    conditions.javascript.typeAware[typeAwareMode ? 'on' : 'off'],
  )
}

function scopedBlock(
  name: string,
  files: NonNullable<FlatConfigItem['files']>,
  rules: Rules,
  more: Partial<FlatConfigItem> = {},
): FlatConfigItem {
  return { name, files, rules, ...more } as FlatConfigItem
}

/** Combines scopes as AND groups so a file must match every scope to enter the block. */
function intersectScopes(...scopes: readonly string[][]): string[][] {
  return scopes.reduce<string[][]>(
    (combinations, scope) =>
      combinations.flatMap(prefix => scope.map(pattern => [...prefix, pattern])),
    [[]],
  )
}

/** Retires JavaScript-only rules so a typed component scope uses only its TypeScript baseline. */
function retiredRules(source: Rules, replacement: Rules): Rules {
  return Object.fromEntries(
    Object.keys(source)
      .filter(rule => !(rule in replacement))
      .map(rule => [rule, 'off']),
  )
}

/** TypeScript baseline rules with the selected type-aware fallback mode applied. */
function typescriptRules(typeAwareMode: boolean): Rules {
  return {
    ...TYPESCRIPT_RULES,
    ...TYPESCRIPT_TYPE_AWARE[typeAwareMode ? 'on' : 'off'],
  }
}

/** Builds the staged flat-config blocks, in precedence order, before user configurations. */
export function createBlocks(
  options: OxlintOptions,
  project: ProjectContext,
  typeAwareMode = false,
): FlatConfigItem[] {
  const targets = resolveActivation(options, project.manifest)
  const kind = moduleKindOf(project)
  const blocks: FlatConfigItem[] = [
    globalIgnores(resolveIgnores(options.ignores), 'lumirelle/ignores'),
  ]

  const rootOptions: Record<string, boolean> = {}
  if (options.typeAware !== undefined) {
    rootOptions.typeAware = options.typeAware
  }
  if (options.typeCheck !== undefined) {
    rootOptions.typeCheck = options.typeCheck
  }
  if (Object.keys(rootOptions).length > 0) {
    blocks.push({ name: 'lumirelle/type-aware', options: rootOptions })
  }

  // oxlint-flat-config already defaults categories.correctness off and enables every installed plugin.
  blocks.push({ name: 'lumirelle/base', env: { ...base.env } })

  const vueFiles = targets.vue ? VUE_FILES : []
  const tsFiles = [...TYPED_FILES, ...(targets.vue ? [] : VUE_FILES)]
  const jsFiles = [...JS_FILES, ...vueFiles, ...(targets.typescript ? [] : tsFiles)]

  const javascriptOptions = moduleOptions(options.javascript)
  const javascriptRules = mergedRules(
    options,
    'javascript',
    javascriptOptions,
    undefined,
    javascriptConditionRules(typeAwareMode),
  )
  blocks.push(scopedBlock('lumirelle/javascript', jsFiles, javascriptRules))
  blocks.push(
    scopedBlock(
      'lumirelle/javascript/esm',
      esmOnlyFiles(kind),
      mergedRules(
        options,
        'javascript',
        javascriptOptions,
        undefined,
        inventoryRules(conditions.javascript.esmOnly),
      ),
    ),
  )

  if (targets.typescript) {
    const typescriptOptions = moduleOptions(options.typescript)
    const tsRules = typescriptRules(typeAwareMode)
    const tsOverrides = typescriptOptions?.overridesTypeAware
    blocks.push(
      scopedBlock(
        'lumirelle/typescript',
        tsFiles,
        mergedRules(options, 'typescript', typescriptOptions, tsOverrides, tsRules),
      ),
    )

    if (targets.vue) {
      blocks.push(
        scopedBlock(
          'lumirelle/typescript/vue',
          VUE_FILES,
          mergedRules(options, 'typescript', typescriptOptions, tsOverrides, {
            ...retiredRules(javascriptRules, tsRules),
            ...tsRules,
          }),
        ),
      )
    }

    const commonjs = project.manifest.type === 'commonjs'
    blocks.push(
      scopedBlock(
        'lumirelle/typescript/esm',
        commonjs ? TS_COMMONJS_ESM_FILES : TS_ESM_FILES,
        mergedRules(options, 'typescript', typescriptOptions, tsOverrides, TYPESCRIPT_ESM_ONLY),
      ),
    )
  }

  if (targets.node) {
    const nodeOptions = moduleOptions(options.node)
    blocks.push(
      scopedBlock(
        'lumirelle/node',
        PROGRAM_FILES,
        mergedRules(options, 'node', nodeOptions, undefined, inventoryRules(inventory.node)),
      ),
    )
    blocks.push(
      scopedBlock(
        'lumirelle/node/commonjs',
        commonjsOnlyFiles(kind),
        mergedRules(
          options,
          'node',
          nodeOptions,
          undefined,
          inventoryRules(conditions.node.commonjsOnly),
        ),
      ),
    )
  }

  if (targets.jsx) {
    const a11yOptions = jsxA11yOptions(options)
    blocks.push(
      scopedBlock(
        'lumirelle/jsx-a11y',
        a11yOptions?.files ?? JSX_FILES,
        mergedRules(options, 'jsx', a11yOptions, undefined, FRAMEWORK_RULES['jsx-a11y']),
      ),
    )
  }

  const reactOptions = moduleOptions(options.react)
  const reactFiles = reactOptions?.files ?? JSX_FILES
  if (targets.react) {
    blocks.push(
      scopedBlock(
        'lumirelle/react',
        reactFiles,
        mergedRules(options, 'react', reactOptions, undefined, FRAMEWORK_RULES.react),
      ),
    )
  }

  const nextjsOptions = moduleOptions(options.nextjs)
  const nextjsFiles = nextjsOptions?.files ?? NEXT_FILES
  if (targets.nextjs) {
    blocks.push(
      scopedBlock(
        'lumirelle/nextjs',
        nextjsFiles,
        mergedRules(options, 'nextjs', nextjsOptions, undefined, FRAMEWORK_RULES.nextjs),
      ),
    )
  }

  if (targets.react && targets.nextjs) {
    blocks.push(
      scopedBlock(
        'lumirelle/react/routes',
        intersectScopes(reactFiles, nextjsFiles, ROUTE_FILES),
        mergedRules(options, 'react', reactOptions, undefined, REACT_NEXTJS_ROUTE_RULES),
      ),
    )
  }

  if (targets.vue) {
    const vueOptions = moduleOptions(options.vue)
    const defaults: Rules = {
      ...VUE_SCRIPT_SETUP_RULES,
      ...(targets.typescript ? VUE_TYPESCRIPT_SCRIPT_SETUP_RULES : {}),
    }
    blocks.push(
      scopedBlock(
        'lumirelle/vue',
        vueOptions?.files ?? VUE_FILES,
        mergedRules(options, 'vue', vueOptions, undefined, defaults),
        { globals: VUE_SCRIPT_SETUP_GLOBALS },
      ),
    )
  }

  const activeRunners = (['jest', 'vitest'] as const)
    .filter(key => targets[key])
    .map(key => {
      const runnerOptions = moduleOptions(options[key])
      return { key, runnerOptions, files: runnerOptions?.files ?? TEST_FILES }
    })
  const testFiles = [...new Set([...TEST_FILES, ...activeRunners.flatMap(runner => runner.files)])]
  blocks.push(scopedBlock('lumirelle/tests', testFiles, TEST_EXCEPTION_RULES))

  for (const { key, runnerOptions, files } of activeRunners) {
    blocks.push(
      scopedBlock(
        `lumirelle/${key}`,
        files,
        mergedRules(options, key, runnerOptions, undefined, inventoryRules(inventory[key])),
      ),
    )
  }

  return blocks
}
