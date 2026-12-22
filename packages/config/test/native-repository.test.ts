import type { OxlintConfig } from 'oxlint'
import type { Rules } from '../src/native'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { minimatch } from 'minimatch'
import { describe, expect, it } from 'vitest'
import { conditions, rules as inventory } from '../src/native/rules'
import { runNativeOxlint } from './helpers/native-oxlint'

const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url))

function matches(pattern: string, file: string): boolean {
  return minimatch(file, pattern, { dot: true })
}

/** Effective rules for one file after applying every matching resolved override in order. */
function effectiveRules(config: OxlintConfig, file: string): Rules {
  const rules: Rules = { ...config.rules }
  for (const override of config.overrides ?? []) {
    const included = (override.files ?? ['**/*']).some(pattern => matches(pattern, file))
    const excluded = (override.excludeFiles ?? []).some(pattern => matches(pattern, file))
    if (included && !excluded) {
      Object.assign(rules, override.rules ?? {})
    }
  }
  return rules
}

function severity(entry: unknown): unknown {
  return Array.isArray(entry) ? entry[0] : entry
}

function isEnabled(entry: unknown): boolean {
  return severity(entry) !== 'off' && severity(entry) !== 0
}

function enabledRules(rules: Rules): Rules {
  return Object.fromEntries(Object.entries(rules).filter(([, entry]) => isEnabled(entry)))
}

const typescriptModuleRules: Rules = {
  ...inventory.typescript,
  ...conditions.typescript.typeAware.on,
} as unknown as Rules

const typescriptEsmRules: Rules = {
  ...typescriptModuleRules,
  ...conditions.typescript.esmOnly,
}

const javascriptEsmRules: Rules = {
  ...inventory.javascript,
  ...conditions.javascript.esmOnly,
  ...conditions.javascript.typeAware.on,
} as unknown as Rules

const nodeRules: Rules = { ...inventory.node } as unknown as Rules

function expectedRepositoryRules(file: string): Rules {
  if (file.endsWith('.test.ts') || file.endsWith('.test.js')) {
    return {
      ...typescriptEsmRules,
      ...nodeRules,
      ...conditions.tests.rules,
      ...inventory.vitest,
    }
  }
  if (file.endsWith('.js')) {
    return {
      ...javascriptEsmRules,
      ...nodeRules,
    }
  }
  return {
    ...typescriptEsmRules,
    ...nodeRules,
  }
}

describe('the staged repository native configuration', () => {
  it('resolves the full repository configuration from the staged factory', async () => {
    const { default: composer } = (await import(
      pathToFileURL(join(repositoryRoot, 'oxlint.config.native.ts')).href
    )) as { default: PromiseLike<OxlintConfig> }
    const config = await composer

    expect(config.options).toEqual({ typeAware: true, typeCheck: true })
    expect(config.categories).toEqual({ correctness: 'off' })
    expect(config.ignorePatterns).toEqual(
      expect.arrayContaining([
        '/**/dist',
        '/**/node_modules',
        '/packages/config/test/fixtures/**',
        '/playground/*/*/src/**',
        '/playground/*/src/**',
      ]),
    )
  })

  it.each([
    'packages/config/src/native/blocks.ts',
    'oxlint.config.native.ts',
    'docs/.vitepress/config.ts',
    'taze.config.js',
    'packages/config/test/native-factory.test.ts',
  ])('matches the approved draft for representative repository file %s', async file => {
    const { default: composer } = (await import(
      pathToFileURL(join(repositoryRoot, 'oxlint.config.native.ts')).href
    )) as { default: PromiseLike<OxlintConfig> }
    const config = await composer

    expect(enabledRules(effectiveRules(config, file))).toEqual(
      enabledRules(expectedRepositoryRules(file)),
    )
  })

  it('enables no rule outside the approved inventory and conditions', async () => {
    const { default: composer } = (await import(
      pathToFileURL(join(repositoryRoot, 'oxlint.config.native.ts')).href
    )) as { default: PromiseLike<OxlintConfig> }
    const config = await composer
    const approved = new Set([
      ...Object.values(inventory).flatMap(rules => Object.keys(rules)),
      ...Object.values(conditions.javascript.typeAware).flatMap(rules => Object.keys(rules)),
      ...Object.keys(conditions.javascript.esmOnly),
      ...Object.keys(conditions.typescript.esmOnly),
      ...Object.values(conditions.typescript.typeAware).flatMap(rules => Object.keys(rules)),
      ...Object.keys(conditions.node.commonjsOnly),
      ...Object.keys(conditions.tests.rules),
      ...Object.keys(conditions.react.nextjsRouteFiles),
      ...Object.keys(conditions.vue.javascriptScriptSetup.rules),
      ...Object.keys(conditions.vue.typescriptScriptSetup),
    ])
    const configured = new Set<string>()
    for (const entry of [
      config.rules ?? {},
      ...(config.overrides ?? []).map(item => item.rules ?? {}),
    ]) {
      for (const rule of Object.keys(entry)) {
        configured.add(rule)
      }
    }

    expect([...configured].filter(rule => !approved.has(rule))).toEqual([])
  })

  it('lints the staged repository configuration itself without diagnostics', () => {
    const result = runNativeOxlint(repositoryRoot, [
      '--config',
      join(repositoryRoot, 'oxlint.config.native.ts'),
      '--type-aware',
      '--format',
      'json',
      'oxlint.config.native.ts',
    ])
    expect(result.status, result.stderr).toBe(0)
    const report = JSON.parse(result.stdout.slice(result.stdout.indexOf('{'))) as {
      number_of_files: number
      diagnostics: unknown[]
    }
    expect(report.number_of_files).toBe(1)
    expect(report.diagnostics).toEqual([])
  })

  it('runs real Oxlint over this repository with representative files examined', () => {
    const result = runNativeOxlint(repositoryRoot, [
      '--config',
      join(repositoryRoot, 'oxlint.config.native.ts'),
      '--type-aware',
      '--format',
      'json',
      '.',
    ])
    expect(result.status === 0 || result.status === 1, result.stderr).toBe(true)
    const report = JSON.parse(result.stdout.slice(result.stdout.indexOf('{'))) as {
      number_of_files: number
    }
    expect(report.number_of_files).toBeGreaterThan(150)
  })
})
