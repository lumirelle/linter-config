import type { FlatConfigItem } from 'oxlint-flat-config'
import type { BlockName, ModuleOptions, OxlintOptions, Rules } from './types'
import { globalIgnores } from 'oxlint-flat-config'
import { resolveIgnores } from './ignores'

/**
 * Staged native blocks.
 *
 * Project-relative detection arrives with #66, the remaining rule inventory with #69-#74, and
 * full handoff wiring later. This stage keeps named block shapes, replacement file scopes,
 * ignores, override precedence, scoped conditional exceptions and Composer addressability in
 * place.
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
  defaults: Rules = {},
  typeAwareOverrides?: Rules,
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
      mergedRules(options, 'javascript', options.javascript, throwRules),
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
          throwRules,
          moduleOptions?.overridesTypeAware,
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

  const reactOptions = isModuleObject(options.react) ? options.react : undefined
  const reactFiles = reactOptions?.files ?? JSX_FILES
  if (targets.react) {
    blocks.push(
      scopedBlock('lumirelle/react', reactFiles, mergedRules(options, 'react', reactOptions)),
    )
  }

  const nextOptions = isModuleObject(options.nextjs) ? options.nextjs : undefined
  const nextFiles = nextOptions?.files ?? NEXT_FILES
  if (targets.nextjs) {
    blocks.push(
      scopedBlock('lumirelle/nextjs', nextFiles, mergedRules(options, 'nextjs', nextOptions)),
    )
  }

  if (targets.react && targets.nextjs) {
    blocks.push(
      scopedBlock(
        'lumirelle/react/routes',
        intersectScopes(reactFiles, nextFiles, ROUTE_FILES),
        mergedRules(options, 'react', reactOptions, ROUTE_EXPORT_RULES),
      ),
    )
  }

  if (targets.vue) {
    const moduleOptions = isModuleObject(options.vue) ? options.vue : undefined
    const defaults: Rules = {
      ...VUE_SCRIPT_SETUP_RULES,
      ...(targets.typescript ? VUE_TYPESCRIPT_SCRIPT_SETUP_RULES : {}),
    }
    blocks.push(
      scopedBlock(
        'lumirelle/vue',
        moduleOptions?.files ?? VUE_FILES,
        mergedRules(options, 'vue', moduleOptions, defaults),
        { globals: VUE_SCRIPT_SETUP_GLOBALS },
      ),
    )
  }

  blocks.push(scopedBlock('lumirelle/tests', TEST_FILES, TEST_EXCEPTION_RULES))

  for (const key of ['jest', 'vitest'] as const) {
    if (!targets[key]) {
      continue
    }
    const moduleOptions = isModuleObject(options[key]) ? options[key] : undefined
    blocks.push(
      scopedBlock(
        `lumirelle/${key}`,
        moduleOptions?.files ?? TEST_FILES,
        mergedRules(options, key, moduleOptions, TEST_EXCEPTION_RULES),
      ),
    )
  }

  return blocks
}
