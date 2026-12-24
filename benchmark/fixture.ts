import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { isJsonObject, parseJsonChecked } from '../scripts/json'
import { CORPUS_MANIFEST } from './corpus'

const resolver = createRequire(import.meta.url)

/** Config file names Oxlint might discover in an ancestor directory. */
const OXLINT_CONFIG_FILENAMES = [
  'oxlint.config.ts',
  'oxlint.config.mts',
  'oxlint.config.cts',
  'oxlint.config.js',
  'oxlint.config.mjs',
  'oxlint.config.cjs',
  'oxlint.config.jsx',
  'oxlint.config.tsx',
  '.oxlintrc.json',
  '.oxlintrc.jsonc',
] as const

export interface BuiltProject {
  packageDirectory: string
  entryPath: string
  version: string
}

export interface OxlintBinary {
  binaryPath: string
  version: string
}

export interface BackendVersion {
  name: string
  version: string
}

export interface Fixture {
  directory: string
  remove: () => void
}

interface PackageManifest {
  version?: string
}

function isPackageManifest(value: unknown): value is PackageManifest {
  return isJsonObject(value)
}

function packageLocation(specifier: string): {
  directory: string
  manifest: PackageManifest
} {
  const manifestPath = resolver.resolve(`${specifier}/package.json`)
  const manifest = parseJsonChecked(readFileSync(manifestPath, 'utf8'), isPackageManifest)
  return {
    directory: realpathSync(dirname(manifestPath)),
    manifest,
  }
}

/** Finds the nearest Oxlint configuration file in `directory` or one of its ancestors. */
export function findInheritedConfig(directory: string): string | undefined {
  let current = resolve(directory)
  while (true) {
    for (const name of OXLINT_CONFIG_FILENAMES) {
      const candidate = join(current, name)
      if (existsSync(candidate)) {
        return candidate
      }
    }
    const parent = dirname(current)
    if (parent === current) {
      return undefined
    }
    current = parent
  }
}

/** Fails visibly if an ancestor directory would contribute inherited Oxlint settings. */
export function assertNoInheritedConfigs(directory: string): void {
  const inherited = findInheritedConfig(directory)
  if (inherited != null) {
    throw new Error(`Inherited Oxlint configuration would affect the benchmark fixture: ${inherited}`)
  }
}

/** Resolves the built public Root entry of `@lumirelle/linter-config`. */
export function resolveBuiltProject(): BuiltProject {
  const { directory, manifest } = packageLocation('@lumirelle/linter-config')
  const entryPath = join(directory, 'dist', 'index.mjs')
  if (!existsSync(entryPath)) {
    throw new Error(`Missing built public Root entry at ${entryPath}; run \`mise run build\` before the benchmark.`)
  }
  return {
    packageDirectory: directory,
    entryPath,
    version: manifest.version ?? 'unknown',
  }
}

/** Resolves the pinned Oxlint CLI installed for the benchmark workspace. */
export function resolveOxlint(): OxlintBinary {
  const { directory, manifest } = packageLocation('oxlint')
  return {
    binaryPath: join(directory, 'bin', 'oxlint'),
    version: manifest.version ?? 'unknown',
  }
}

/** Resolves the pinned type-aware backend version recorded in the environment evidence. */
export function resolveBackend(): BackendVersion {
  const { manifest } = packageLocation('tsrs')
  return {
    name: 'tsrs',
    version: manifest.version ?? 'unknown',
  }
}

/**
 * Writes one isolated consumer fixture under `parentDirectory`.
 *
 * The fixture contains only the deterministic `src/` corpus, the mock manifest and a consumer
 * `node_modules` link to the built package, so the project arm imports the public Root entry.
 */
export function createCorpusFixture(
  parentDirectory: string,
  name: string,
  sources: ReadonlyMap<string, string>,
  packageDirectory: string,
): Fixture {
  const directory = join(parentDirectory, name)
  mkdirSync(join(directory, 'src'), { recursive: true })
  writeFileSync(join(directory, 'package.json'), `${JSON.stringify(CORPUS_MANIFEST, null, 2)}\n`)
  for (const [file, contents] of sources) {
    writeFileSync(join(directory, 'src', file), contents)
  }
  const scopeDirectory = join(directory, 'node_modules', '@lumirelle')
  mkdirSync(scopeDirectory, { recursive: true })
  symlinkSync(
    packageDirectory,
    join(scopeDirectory, 'linter-config'),
    process.platform === 'win32' ? 'junction' : 'dir',
  )
  return {
    directory,
    remove: (): void => {
      rmSync(directory, { recursive: true, force: true, maxRetries: 4 })
    },
  }
}
