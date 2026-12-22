import type { FlatConfigItem } from 'oxlint-flat-config'
import type { BlockName, ModuleOptions, OxlintOptions, Rules } from './types'
import { globalIgnores } from 'oxlint-flat-config'
import { resolveIgnores } from './ignores'

/**
 * Staged scaffold blocks.
 *
 * Project-relative detection arrives with #66, replacement scopes and conditional contributions
 * with #67/#72/#73/#74, and the reviewed rule inventory with #69-#74. This stage keeps the named
 * block shapes, option merging, ignores and Composer addressability in place with no implicit
 * rules besides what callers configure.
 */

const PROGRAM_FILES = ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue,svelte,astro}']
const JSX_FILES = ['**/*.{jsx,tsx}']
const TS_FILES = ['**/*.{ts,mts,cts,tsx}', '**/*.{vue,svelte,astro}']
const VUE_FILES = ['**/*.vue']
const NEXT_FILES = ['**/*.{js,jsx,ts,tsx}']
const TEST_FILES = ['**/__tests__/**/*', '**/*.{test,spec}.{js,mjs,cjs,jsx,ts,mts,cts,tsx}']

const isModuleObject = <T extends object>(value: boolean | T | undefined): value is T =>
  typeof value === 'object' && value !== null

const enabled = (value: boolean | object | undefined, fallback: boolean): boolean =>
  value === undefined ? fallback : value !== false

function enabledTargets(options: OxlintOptions): Record<Exclude<BlockName, 'jsx'>, boolean> {
  return {
    javascript: true,
    // Manifest detection is staged in #66; explicit values and option objects work now.
    typescript: enabled(options.typescript, false),
    react: enabled(options.react, false),
    nextjs: enabled(options.nextjs, false),
    vue: enabled(options.vue, false),
    node: enabled(options.node, true),
    jest: enabled(options.jest, false),
    vitest: enabled(options.vitest, false),
  }
}

function accessibilityEnabled(options: OxlintOptions, react: boolean, vue: boolean): boolean {
  if (options.jsx === false) {
    return false
  }
  if (typeof options.jsx === 'boolean') {
    return options.jsx || react || vue
  }
  if (isModuleObject(options.jsx)) {
    const a11y = options.jsx.a11y
    if (a11y === undefined) {
      return react || vue
    }
    return enabled(a11y, false)
  }
  return react || vue
}

function mergedRules(
  options: OxlintOptions,
  key: BlockName,
  moduleOptions: ModuleOptions | undefined,
  typeAwareOverrides?: Rules,
  defaults: Rules = {},
): Rules {
  return {
    ...defaults,
    ...options.overrides?.[key],
    ...moduleOptions?.overrides,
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
export function createBlocks(options: OxlintOptions, typeAwareMode = false): FlatConfigItem[] {
  const targets = enabledTargets(options)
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
    const moduleOptions = isModuleObject(options.typescript) ? options.typescript : undefined
    blocks.push(
      scopedBlock(
        'lumirelle/typescript',
        TS_FILES,
        mergedRules(
          options,
          'typescript',
          moduleOptions,
          moduleOptions?.overridesTypeAware,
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
        mergedRules(options, 'node', isModuleObject(options.node) ? options.node : undefined),
      ),
    )
  }

  if (accessibilityEnabled(options, targets.react, targets.vue)) {
    const moduleOptions = isModuleObject(options.jsx)
      ? isModuleObject(options.jsx.a11y)
        ? options.jsx.a11y
        : undefined
      : undefined
    blocks.push(
      scopedBlock(
        'lumirelle/jsx-a11y',
        moduleOptions?.files ?? JSX_FILES,
        mergedRules(options, 'jsx', moduleOptions),
      ),
    )
  }

  if (targets.react) {
    const moduleOptions = isModuleObject(options.react) ? options.react : undefined
    blocks.push(
      scopedBlock(
        'lumirelle/react',
        moduleOptions?.files ?? JSX_FILES,
        mergedRules(options, 'react', moduleOptions),
      ),
    )
  }

  if (targets.nextjs) {
    const moduleOptions = isModuleObject(options.nextjs) ? options.nextjs : undefined
    blocks.push(
      scopedBlock(
        'lumirelle/nextjs',
        moduleOptions?.files ?? NEXT_FILES,
        mergedRules(options, 'nextjs', moduleOptions),
      ),
    )
  }

  if (targets.vue) {
    const moduleOptions = isModuleObject(options.vue) ? options.vue : undefined
    blocks.push(
      scopedBlock(
        'lumirelle/vue',
        moduleOptions?.files ?? VUE_FILES,
        mergedRules(options, 'vue', moduleOptions),
      ),
    )
  }

  for (const key of ['jest', 'vitest'] as const) {
    if (!targets[key]) {
      continue
    }
    const moduleOptions = isModuleObject(options[key]) ? options[key] : undefined
    blocks.push(
      scopedBlock(
        `lumirelle/${key}`,
        moduleOptions?.files ?? TEST_FILES,
        mergedRules(options, key, moduleOptions),
      ),
    )
  }

  return blocks
}
