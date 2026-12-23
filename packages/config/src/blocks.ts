import type { FlatConfigItem } from 'oxlint-flat-config'
import type { PackageManifest } from './project'
import type { BlockName, ModuleOptions, OxlintOptions, RuleConfig, Rules } from './types'
import { globalIgnores } from 'oxlint-flat-config'
import { jsxA11yOptions, moduleOptions, resolveActivation } from './activation'
import { resolveIgnores } from './ignores'
import { base, conditions, rules as inventory } from './rules'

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

function mergedRules(
  options: OxlintOptions,
  key: BlockName,
  blockOptions: ModuleOptions | undefined,
  defaults: Record<string, Readonly<RuleConfig>>,
  typeAwareOverrides?: Rules,
): Rules {
  return {
    ...defaults,
    ...options.overrides?.[key],
    ...blockOptions?.overrides,
    ...typeAwareOverrides,
  } as Rules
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
  let combinations: string[][] = [[]]
  for (const scope of scopes) {
    const next: string[][] = []
    for (const prefix of combinations) {
      for (const pattern of scope) {
        next.push([...prefix, pattern])
      }
    }
    combinations = next
  }
  return combinations
}

/** Retires JavaScript-only rules so a typed component scope uses only its TypeScript baseline. */
function retiredRules(source: Rules, replacement: object): Rules {
  return Object.fromEntries(
    Object.keys(source)
      .filter(rule => !(rule in replacement))
      .map(rule => [rule, 'off']),
  )
}

/** Builds the flat-config blocks, in precedence order, before user configurations. */
export function createBlocks(
  options: OxlintOptions,
  manifest: PackageManifest,
  typeAwareMode: boolean,
): FlatConfigItem[] {
  const targets = resolveActivation(options, manifest)
  const commonjs = manifest.type === 'commonjs'
  const mode = typeAwareMode ? 'on' : 'off'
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
  const tsEsmFiles = commonjs ? TS_COMMONJS_ESM_FILES : TS_ESM_FILES
  const jsEsmFiles = commonjs ? ['**/*.mjs'] : ['**/*.{js,jsx,mjs}']
  if (!targets.typescript) {
    jsEsmFiles.push(...tsEsmFiles)
  }
  const vueOptions = moduleOptions(options.vue)
  const vueScope = vueOptions?.files ?? VUE_FILES

  const javascriptOptions = moduleOptions(options.javascript)
  const javascriptRules = mergedRules(options, 'javascript', javascriptOptions, {
    ...inventory.javascript,
    ...conditions.javascript.typeAware[mode],
  })
  blocks.push(
    scopedBlock('lumirelle/javascript', jsFiles, javascriptRules),
    scopedBlock(
      'lumirelle/javascript/esm',
      jsEsmFiles,
      mergedRules(options, 'javascript', javascriptOptions, conditions.javascript.esmOnly),
    ),
  )

  if (targets.typescript) {
    const typescriptOptions = moduleOptions(options.typescript)
    const defaults = { ...inventory.typescript, ...conditions.typescript.typeAware[mode] }
    const tsOverrides = typescriptOptions?.overridesTypeAware
    const tsRules = mergedRules(options, 'typescript', typescriptOptions, defaults, tsOverrides)
    blocks.push(scopedBlock('lumirelle/typescript', tsFiles, tsRules))

    if (targets.vue) {
      blocks.push(
        scopedBlock('lumirelle/typescript/vue', VUE_FILES, {
          ...retiredRules(javascriptRules, defaults),
          ...tsRules,
        }),
      )
    }

    blocks.push(
      scopedBlock(
        'lumirelle/typescript/esm',
        tsEsmFiles,
        mergedRules(
          options,
          'typescript',
          typescriptOptions,
          conditions.typescript.esmOnly,
          tsOverrides,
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
        mergedRules(options, 'node', nodeOptions, inventory.node),
      ),
      scopedBlock(
        'lumirelle/node/commonjs',
        commonjs ? ['**/*.{cjs,cts,js,jsx,ts,tsx}'] : ['**/*.{cjs,cts}'],
        mergedRules(options, 'node', nodeOptions, conditions.node.commonjsOnly),
      ),
    )
  }

  if (targets.jsx) {
    const a11yOptions = jsxA11yOptions(options)
    blocks.push(
      scopedBlock(
        'lumirelle/jsx-a11y',
        a11yOptions?.files ?? JSX_FILES,
        mergedRules(options, 'jsx', a11yOptions, inventory['jsx-a11y']),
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
        mergedRules(options, 'react', reactOptions, inventory.react),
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
        mergedRules(options, 'nextjs', nextjsOptions, inventory.nextjs),
      ),
    )
  }

  if (targets.react && targets.nextjs) {
    blocks.push(
      scopedBlock(
        'lumirelle/react/routes',
        intersectScopes(reactFiles, nextjsFiles, ROUTE_FILES),
        mergedRules(options, 'react', reactOptions, conditions.react.nextjsRouteFiles),
      ),
    )
  }

  if (targets.vue) {
    const defaults = {
      ...inventory.vue,
      ...conditions.vue.javascriptScriptSetup.rules,
      ...(targets.typescript ? conditions.vue.typescriptScriptSetup : {}),
    }
    blocks.push(
      scopedBlock('lumirelle/vue', vueScope, mergedRules(options, 'vue', vueOptions, defaults), {
        globals: { ...conditions.vue.javascriptScriptSetup.globals },
      }),
    )
  }

  const activeRunners = (['jest', 'vitest'] as const)
    .filter(key => targets[key])
    .map(key => {
      const runnerOptions = moduleOptions(options[key])
      return { key, runnerOptions, files: runnerOptions?.files ?? TEST_FILES }
    })
  const testFiles = [...new Set([...TEST_FILES, ...activeRunners.flatMap(runner => runner.files)])]
  blocks.push(scopedBlock('lumirelle/tests', testFiles, { ...conditions.tests.rules }))

  for (const { key, runnerOptions, files } of activeRunners) {
    blocks.push(
      scopedBlock(
        `lumirelle/${key}`,
        files,
        mergedRules(options, key, runnerOptions, inventory[key]),
      ),
    )
  }

  return blocks
}
