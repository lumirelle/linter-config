import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { minimatch } from 'minimatch'
import type { OxlintConfig } from 'oxlint'
import { isJsonObject, parseJsonChecked } from '../../../../scripts/json'
import type { Rules } from '../../src'
import { createNativeProject, DEFAULT_MANIFEST, PACKAGE_ENTRY_URL } from './native-oxlint'

function isOxlintConfig(value: unknown): value is OxlintConfig {
  return isJsonObject(value)
}

/** Parses serialized resolved configuration emitted by the factory. */
export function parseOxlintConfigJson(text: string): OxlintConfig {
  return parseJsonChecked(text, isOxlintConfig)
}

/** Copies a readonly inventory slice into the mutable rule map shape Oxlint accepts. */
export function asRules(source: object): Rules {
  return { ...source }
}

function matches(pattern: string, file: string): boolean {
  return minimatch(file, pattern.replace(/^\.\//u, ''), { dot: true })
}

function appliesToFile(override: NonNullable<OxlintConfig['overrides']>[number], file: string): boolean {
  const included = override.files.some((pattern) => matches(pattern, file))
  const excluded = (override.excludeFiles ?? []).some((pattern) => matches(pattern, file))
  return included && !excluded
}

/** Effective rules for one file after applying every matching resolved override. */
export function effectiveRules(config: OxlintConfig, file: string): Rules {
  const rules: Rules = { ...config.rules }
  for (const override of config.overrides ?? []) {
    if (appliesToFile(override, file)) {
      Object.assign(rules, override.rules ?? {})
    }
  }
  return rules
}

/** Effective globals for one file after applying every matching resolved override. */
export function effectiveGlobals(config: OxlintConfig, file: string): NonNullable<OxlintConfig['globals']> {
  const globals = { ...config.globals }
  for (const override of config.overrides ?? []) {
    if (appliesToFile(override, file)) {
      Object.assign(globals, override.globals ?? {})
    }
  }
  return globals
}

export function configSource(options: string | Record<string, unknown> = ''): string {
  return `import { oxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint(${typeof options === 'string' ? options : JSON.stringify(options)})
`
}

/** Resolves a consumer configuration from a scratch project with its own manifest. */
export function resolveConsumerConfig(
  options: Record<string, unknown>,
  manifest: Record<string, unknown> = DEFAULT_MANIFEST,
): OxlintConfig {
  const fixture = createNativeProject('lumirelle-native-consumer-config-', configSource(options), {}, manifest)
  try {
    const configPath = `${fixture.directory}/oxlint.config.mjs`
    const script = `const module = await import(${JSON.stringify(pathToFileURL(configPath).href)})
const config = await module.default
process.stdout.write(JSON.stringify(config))
`
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval', script], {
      cwd: fixture.directory,
      encoding: 'utf8',
    })
    if (result.status !== 0) {
      throw new Error(`Resolving the fixture configuration failed: ${result.stderr}`)
    }
    return parseOxlintConfigJson(result.stdout)
  } finally {
    fixture.remove()
  }
}
