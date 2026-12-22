import type { FlatConfigItem } from 'oxlint-flat-config'
import type { ProjectContext } from './project'
import type { BlockName, ModuleOptions, OxlintOptions, Rules } from './types'
import { globalIgnores } from 'oxlint-flat-config'
import { jsxA11yOptions, moduleOptions, resolveActivation } from './activation'
import { resolveIgnores } from './ignores'

/**
 * Staged native blocks.
 *
 * Project-relative detection is in place. The remaining rule inventory arrives with #69-#74 and
 * full handoff wiring later. This stage keeps named block shapes, activation, replacement file
 * scopes, ignores, override precedence, scoped conditional exceptions and Composer addressability
 * in place.
 */

const PROGRAM_FILES = ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue,svelte,astro}']
const JSX_FILES = ['**/*.{jsx,tsx}']
const TS_FILES = ['**/*.{ts,mts,cts,tsx}', '**/*.{vue,svelte,astro}']
const VUE_FILES = ['**/*.vue']
const NEXT_FILES = ['**/*.{js,jsx,ts,tsx}']
const ROUTE_FILES = ['**/app/**/{page,layout,route}.{jsx,tsx}']
const TEST_FILES = ['**/__tests__/**/*', '**/*.{test,spec}.{js,mjs,cjs,jsx,ts,mts,cts,tsx}']

// Conditional contributions already owned by file scopes; full rule inventories arrive later.
const ROUTE_EXPORT_RULES: Rules = {
  'react/only-export-components': [
    'error',
    {
      allowExportNames: [
        'dynamic',
        'dynamicParams',
        'revalidate',
        'fetchCache',
        'runtime',
        'preferredRegion',
        'maxDuration',
        'generateStaticParams',
        'metadata',
        'generateMetadata',
        'viewport',
        'generateViewport',
        'generateImageMetadata',
        'generateSitemaps',
      ],
    },
  ],
}
const TEST_EXCEPTION_RULES: Rules = {
  'max-nested-callbacks': 'off',
}
const VUE_SCRIPT_SETUP_RULES: Rules = {
  'vue/no-import-compiler-macros': 'error',
}
const VUE_TYPESCRIPT_SCRIPT_SETUP_RULES: Rules = {
  'vue/define-emits-declaration': 'error',
  'vue/define-props-declaration': 'error',
  'vue/require-typed-ref': 'error',
}
const VUE_SCRIPT_SETUP_GLOBALS: NonNullable<FlatConfigItem['globals']> = {
  defineProps: 'readonly',
  defineEmits: 'readonly',
  defineExpose: 'readonly',
  defineOptions: 'readonly',
  defineSlots: 'readonly',
  defineModel: 'readonly',
  withDefaults: 'readonly',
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

/**
 * Minimal conditional replacement scaffold for #68.
 *
 * The reviewed inventory replaces this pair with the full type-aware conditions in #69-#71.
 */
function throwConditionRules(typeAwareMode: boolean): Rules {
  return {
    'no-throw-literal': typeAwareMode ? 'off' : 'error',
    'typescript/only-throw-error': 'error',
  }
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

  blocks.push({ name: 'lumirelle/base', env: { browser: true, node: true } })

  blocks.push(
    scopedBlock(
      'lumirelle/javascript',
      PROGRAM_FILES,
      mergedRules(options, 'javascript', options.javascript, undefined, throwRules),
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
    blocks.push(
      scopedBlock(
        'lumirelle/node',
        PROGRAM_FILES,
        mergedRules(options, 'node', moduleOptions(options.node)),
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
