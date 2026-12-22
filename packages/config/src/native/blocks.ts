import type { FlatConfigItem } from 'oxlint-flat-config'
import type { ProjectContext } from './project'
import type { BlockName, ModuleOptions, OxlintOptions, Rules } from './types'
import { globalIgnores } from 'oxlint-flat-config'
import { jsxA11yOptions, moduleOptions, resolveActivation } from './activation'
import { resolveIgnores } from './ignores'
import { base, conditions, rules as inventory } from './rules'

/**
 * Staged native blocks.
 *
 * Project-relative detection, file scopes, ignores and overrides are in place. The JavaScript and
 * Node baselines come from the approved inventory in `./rules.ts`; the remaining targets arrive with
 * #70-#74. Named block shapes, activation, replacement file scopes, override precedence, conditional
 * scopes and Composer addressability stay in place.
 */

const PROGRAM_FILES = ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue,svelte,astro}']
const JSX_FILES = ['**/*.{jsx,tsx}']
const TS_FILES = ['**/*.{ts,mts,cts,tsx}', '**/*.{vue,svelte,astro}']
const VUE_FILES = ['**/*.vue']
const NEXT_FILES = ['**/*.{js,jsx,ts,tsx}']
const ROUTE_FILES = ['**/app/**/{page,layout,route}.{jsx,tsx}']
const TEST_FILES = ['**/__tests__/**/*', '**/*.{test,spec}.{js,mjs,cjs,jsx,ts,mts,cts,tsx}']

/** Ambiguous JS/JSX files follow the owning manifest, defaulting to Node's CommonJS kind. */
function moduleKindOf(project: ProjectContext): 'module' | 'commonjs' {
  return project.manifest.type === 'module' ? 'module' : 'commonjs'
}

function esmOnlyFiles(kind: 'module' | 'commonjs'): string[] {
  return kind === 'module' ? ['**/*.{js,jsx,mjs}'] : ['**/*.mjs']
}

function commonjsOnlyFiles(kind: 'module' | 'commonjs'): string[] {
  return kind === 'module' ? ['**/*.cjs'] : ['**/*.{cjs,js,jsx}']
}

/** Copies inventory entries into the mutable rule map shape Oxlint accepts. */
function inventoryRules(...sources: object[]): Rules {
  return Object.assign({}, ...sources) as Rules
}

// Conditional contributions already owned by file scopes; full rule inventories arrive later.
const ROUTE_EXPORT_RULES: Rules = inventoryRules(conditions.react.nextjsRouteFiles)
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

/** Preserves the staged TypeScript throw scaffold until #70 and #71 replace it. */
function throwConditionRules(typeAwareMode: boolean): Rules {
  return inventoryRules(conditions.javascript.typeAware[typeAwareMode ? 'on' : 'off'], {
    'typescript/only-throw-error': inventory.typescript['typescript/only-throw-error'],
  })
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

/** Builds the staged flat-config blocks, in precedence order, before user configurations. */
export function createBlocks(
  options: OxlintOptions,
  project: ProjectContext,
  typeAwareMode = false,
): FlatConfigItem[] {
  const targets = resolveActivation(options, project.manifest)
  const throwRules = throwConditionRules(typeAwareMode)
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

  blocks.push(
    scopedBlock(
      'lumirelle/javascript',
      PROGRAM_FILES,
      mergedRules(
        options,
        'javascript',
        options.javascript,
        undefined,
        javascriptConditionRules(typeAwareMode),
      ),
    ),
  )

  blocks.push(
    scopedBlock(
      'lumirelle/javascript/esm',
      esmOnlyFiles(kind),
      mergedRules(
        options,
        'javascript',
        options.javascript,
        undefined,
        inventoryRules(conditions.javascript.esmOnly),
      ),
    ),
  )

  if (targets.typescript) {
    const typescriptOptions = moduleOptions(options.typescript)
    blocks.push(
      scopedBlock(
        'lumirelle/typescript',
        TS_FILES,
        mergedRules(
          options,
          'typescript',
          typescriptOptions,
          typescriptOptions?.overridesTypeAware,
          throwRules,
        ),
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
        mergedRules(options, 'jsx', a11yOptions),
      ),
    )
  }

  const reactOptions = moduleOptions(options.react)
  const reactFiles = reactOptions?.files ?? JSX_FILES
  if (targets.react) {
    blocks.push(
      scopedBlock('lumirelle/react', reactFiles, mergedRules(options, 'react', reactOptions)),
    )
  }

  const nextjsOptions = moduleOptions(options.nextjs)
  const nextjsFiles = nextjsOptions?.files ?? NEXT_FILES
  if (targets.nextjs) {
    blocks.push(
      scopedBlock('lumirelle/nextjs', nextjsFiles, mergedRules(options, 'nextjs', nextjsOptions)),
    )
  }

  if (targets.react && targets.nextjs) {
    blocks.push(
      scopedBlock(
        'lumirelle/react/routes',
        intersectScopes(reactFiles, nextjsFiles, ROUTE_FILES),
        mergedRules(options, 'react', reactOptions, undefined, ROUTE_EXPORT_RULES),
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

  blocks.push(scopedBlock('lumirelle/tests', TEST_FILES, TEST_EXCEPTION_RULES))

  for (const key of ['jest', 'vitest'] as const) {
    if (!targets[key]) {
      continue
    }
    const runnerOptions = moduleOptions(options[key])
    blocks.push(
      scopedBlock(
        `lumirelle/${key}`,
        runnerOptions?.files ?? TEST_FILES,
        mergedRules(options, key, runnerOptions, undefined, TEST_EXCEPTION_RULES),
      ),
    )
  }

  return blocks
}
