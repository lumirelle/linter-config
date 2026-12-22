import type { FlatConfigItem } from 'oxlint-flat-config'
import type { ProjectContext } from './project'
import type { BlockName, ModuleOptions, OxlintOptions, Rules } from './types'
import { globalIgnores } from 'oxlint-flat-config'
import { jsxA11yOptions, moduleOptions, resolveActivation } from './activation'
import { resolveIgnores } from './ignores'

/**
 * Staged scaffold blocks.
 *
 * Project-relative detection is in place. Replacement scopes and conditional contributions arrive
 * with #67/#72/#73/#74, and the reviewed rule inventory with #69-#74. This stage keeps the named
 * block shapes, activation, option merging, ignores and Composer addressability in place with no
 * implicit rules besides what callers configure.
 */

const PROGRAM_FILES = ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue,svelte,astro}']
const JSX_FILES = ['**/*.{jsx,tsx}']
const TS_FILES = ['**/*.{ts,mts,cts,tsx}', '**/*.{vue,svelte,astro}']
const VUE_FILES = ['**/*.vue']
const NEXT_FILES = ['**/*.{js,jsx,ts,tsx}']
const TEST_FILES = ['**/__tests__/**/*', '**/*.{test,spec}.{js,mjs,cjs,jsx,ts,mts,cts,tsx}']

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
  files: string[],
  rules: Rules,
  more: Partial<FlatConfigItem> = {},
): FlatConfigItem {
  return { name, files, rules, ...more } as FlatConfigItem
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

  if (targets.react) {
    const reactOptions = moduleOptions(options.react)
    blocks.push(
      scopedBlock(
        'lumirelle/react',
        reactOptions?.files ?? JSX_FILES,
        mergedRules(options, 'react', reactOptions),
      ),
    )
  }

  if (targets.nextjs) {
    const nextjsOptions = moduleOptions(options.nextjs)
    blocks.push(
      scopedBlock(
        'lumirelle/nextjs',
        nextjsOptions?.files ?? NEXT_FILES,
        mergedRules(options, 'nextjs', nextjsOptions),
      ),
    )
  }

  if (targets.vue) {
    const vueOptions = moduleOptions(options.vue)
    blocks.push(
      scopedBlock(
        'lumirelle/vue',
        vueOptions?.files ?? VUE_FILES,
        mergedRules(options, 'vue', vueOptions),
      ),
    )
  }

  for (const key of ['jest', 'vitest'] as const) {
    if (!targets[key]) {
      continue
    }
    const runnerOptions = moduleOptions(options[key])
    blocks.push(
      scopedBlock(
        `lumirelle/${key}`,
        runnerOptions?.files ?? TEST_FILES,
        mergedRules(options, key, runnerOptions),
      ),
    )
  }

  return blocks
}
