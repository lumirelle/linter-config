import type { FlatConfigItem } from 'oxlint-flat-config'
import { globalIgnores } from 'oxlint-flat-config'
import { resolveIgnores } from '../ignores'
import { jsxA11yOptions, moduleOptions, resolveActivation } from './activation'
import type { PackageManifest } from './project'
import { base, conditions, rules as inventory } from './rules'
import type { BlockName, ModuleOptions, OxlintOptions, RuleConfig, Rules } from './types'

const PROGRAM_FILES = ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,vue,svelte,astro}']
const JS_FILES = ['**/*.{js,jsx,mjs,cjs}']
const TYPED_FILES = ['**/*.{ts,tsx,mts,cts,svelte,astro}']
const TS_ESM_FILES = ['**/*.{ts,tsx,mts}']
const TS_COMMONJS_ESM_FILES = ['**/*.mts']
const JSX_FILES = ['**/*.{jsx,tsx}']
const VUE_FILES = ['**/*.vue']
const NEXT_FILES = ['**/*.{js,jsx,ts,tsx}']
const ROUTE_FILES = ['**/app/**/{page,layout,route}.{jsx,tsx}']
// Expand Antfu's ?([cm])[jt]s?(x) for Oxlint's glob syntax.
const JS_EXTENSIONS = 'js,jsx,mjs,mjsx,cjs,cjsx'
const TS_EXTENSIONS = 'ts,tsx,mts,mtsx,cts,ctsx'
const SOURCE_EXTENSIONS = `{${JS_EXTENSIONS},${TS_EXTENSIONS}}`
const TEST_FILES = [`**/__tests__/**/*.${SOURCE_EXTENSIONS}`, `**/*.{test,spec,bench,benchmark}.${SOURCE_EXTENSIONS}`]
const DECLARATION_FILES = ['**/*.d.{ts,mts,cts}']

function mergedRules(
  options: OxlintOptions,
  key: BlockName,
  blockOptions: ModuleOptions | undefined,
  defaults: Record<string, Readonly<RuleConfig>>,
  typeAwareOverrides?: Rules,
): Rules {
  const merged: Rules = {}
  for (const source of [defaults, options.overrides?.[key], blockOptions?.overrides, typeAwareOverrides]) {
    Object.assign(merged, source)
  }
  return merged
}

function scopedBlock(
  name: string,
  files: NonNullable<FlatConfigItem['files']>,
  rules: Rules,
  more: Pick<FlatConfigItem, 'globals'> = {},
): FlatConfigItem {
  return { name, files, rules, ...more }
}

function toolingBlocks(
  options: OxlintOptions,
  language: 'javascript' | 'typescript',
  extensions: string,
  node: boolean,
): FlatConfigItem[] {
  const typed = language === 'typescript'
  const blockOptions = moduleOptions(options[language])
  const typeAwareOverrides = typed ? moduleOptions(options.typescript)?.overridesTypeAware : undefined
  const defaults = {
    ...conditions.tooling.rules,
    ...(node ? conditions.tooling.node : {}),
  }
  const scripts = {
    ...defaults,
    ...conditions.tooling.processExit,
    ...(typed ? conditions.tooling.inferredReturns : {}),
  }
  const cli = { ...defaults, ...conditions.tooling.processExit }
  const config = { ...defaults, ...(typed ? conditions.tooling.inferredReturns : {}) }
  return [
    scopedBlock(
      `lumirelle/${language}/scripts`,
      [`**/scripts/**/*.${extensions}`],
      mergedRules(options, language, blockOptions, scripts, typeAwareOverrides),
    ),
    scopedBlock(
      `lumirelle/${language}/cli`,
      [`**/cli/**/*.${extensions}`, `**/cli.${extensions}`],
      mergedRules(options, language, blockOptions, cli, typeAwareOverrides),
    ),
    scopedBlock(
      `lumirelle/${language}/config`,
      [`**/*.config.${extensions}`, `**/*.config.*.${extensions}`],
      mergedRules(options, language, blockOptions, config, typeAwareOverrides),
    ),
  ]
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
      .filter((rule) => !(rule in replacement))
      .map((rule) => [rule, 'off']),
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
  const blocks: FlatConfigItem[] = [globalIgnores(resolveIgnores(options.ignores), 'lumirelle/ignores')]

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
    const defaults = {
      ...inventory.typescript,
      ...conditions.typescript.typeAware[mode],
      ...(options.type === 'app' ? conditions.typescript.app : {}),
    }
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
        mergedRules(options, 'typescript', typescriptOptions, conditions.typescript.esmOnly, tsOverrides),
      ),
      scopedBlock(
        'lumirelle/typescript/declarations',
        DECLARATION_FILES,
        mergedRules(options, 'typescript', typescriptOptions, conditions.typescript.declarations, tsOverrides),
      ),
    )
  }

  const jsExtensions = targets.typescript ? `{${JS_EXTENSIONS}}` : SOURCE_EXTENSIONS
  blocks.push(...toolingBlocks(options, 'javascript', jsExtensions, targets.node))
  if (targets.typescript) {
    blocks.push(...toolingBlocks(options, 'typescript', `{${TS_EXTENSIONS}}`, targets.node))
  } else {
    // Only the JavaScript fallback enables no-unused-vars on declaration files.
    blocks.push(
      scopedBlock(
        'lumirelle/javascript/declarations',
        DECLARATION_FILES,
        mergedRules(options, 'javascript', javascriptOptions, conditions.javascript.declarations),
      ),
    )
  }

  if (targets.node) {
    const nodeOptions = moduleOptions(options.node)
    blocks.push(
      scopedBlock('lumirelle/node', PROGRAM_FILES, mergedRules(options, 'node', nodeOptions, inventory.node)),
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
      scopedBlock('lumirelle/react', reactFiles, mergedRules(options, 'react', reactOptions, inventory.react)),
    )
  }

  const nextjsOptions = moduleOptions(options.nextjs)
  const nextjsFiles = nextjsOptions?.files ?? NEXT_FILES
  if (targets.nextjs) {
    blocks.push(
      scopedBlock('lumirelle/nextjs', nextjsFiles, mergedRules(options, 'nextjs', nextjsOptions, inventory.nextjs)),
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
    .filter((key) => targets[key])
    .map((key) => {
      const runnerOptions = moduleOptions(options[key])
      return { key, runnerOptions, files: runnerOptions?.files ?? TEST_FILES }
    })
  const testFiles = [...new Set([...TEST_FILES, ...activeRunners.flatMap((runner) => runner.files)])]
  blocks.push(
    scopedBlock('lumirelle/tests', testFiles, {
      ...conditions.tests.rules,
      ...(targets.node ? conditions.tooling.node : {}),
    }),
  )
  if (targets.typescript) {
    blocks.push(
      scopedBlock('lumirelle/typescript/tests', intersectScopes(testFiles, [`**/*.{${TS_EXTENSIONS}}`]), {
        ...conditions.tooling.inferredReturns,
      }),
    )
  }

  for (const { key, runnerOptions, files } of activeRunners) {
    blocks.push(scopedBlock(`lumirelle/${key}`, files, mergedRules(options, key, runnerOptions, inventory[key])))
  }

  return blocks
}
