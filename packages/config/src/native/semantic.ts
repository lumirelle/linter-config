import { realpathSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { getCallSites } from 'node:util'

/** Shared-symbol protocol version for root type-aware coordination across package copies. */
const TYPE_AWARE_PROTOCOL = 'lumirelle.linter-config.type-aware.v1'

const REGISTRY_SYMBOL = Symbol.for(TYPE_AWARE_PROTOCOL)
const INTERNAL_DIRECTORY = normalizeConfigLocation(dirname(fileURLToPath(import.meta.url)))
const CACHE_QUERY = /[?&]cache=/u

interface TypeAwareEntry {
  value: boolean
  revision: string
}

type TypeAwareRegistry = Map<string, TypeAwareEntry>

interface CallSiteLike {
  scriptName?: string | null
}

function registry(): TypeAwareRegistry {
  const holder = globalThis as unknown as Record<symbol, unknown>
  const current = holder[REGISTRY_SYMBOL]
  if (current instanceof Map) {
    return current as TypeAwareRegistry
  }
  const created: TypeAwareRegistry = new Map()
  holder[REGISTRY_SYMBOL] = created
  return created
}

/** Canonical key for a config location: real path, forward slashes and platform case folding. */
export function normalizeConfigLocation(location: string): string {
  let canonical = resolve(location)
  try {
    canonical = realpathSync(canonical)
  } catch {
    // Missing files are still normalized lexically so stale entries keep one key.
  }
  const posix = canonical.replaceAll('\\', '/')
  return process.platform === 'win32' ? posix.toLowerCase() : posix
}

/** Converts a stack script name (including Oxlint's cache-busted file URLs) into a location. */
export function extractConfigLocation(scriptName: string | null | undefined): string | undefined {
  if (!scriptName || scriptName.startsWith('node:')) {
    return undefined
  }
  if (scriptName.startsWith('file:')) {
    const url = new URL(scriptName)
    url.search = ''
    url.hash = ''
    return normalizeConfigLocation(fileURLToPath(url))
  }
  return normalizeConfigLocation(scriptName)
}

function isInternalScript(scriptName: string): boolean {
  const location = extractConfigLocation(scriptName)
  if (!location) {
    return true
  }
  return location === INTERNAL_DIRECTORY || location.startsWith(`${INTERNAL_DIRECTORY}/`)
}

function isConfigFrame(scriptName: string, location: string): boolean {
  const basename = location.slice(location.lastIndexOf('/') + 1)
  return basename.startsWith('oxlint.config.') || CACHE_QUERY.test(scriptName)
}

/** Finds the calling configuration from the current stack, skipping this package's frames. */
export function findCallerConfigLocation(
  callSites: readonly CallSiteLike[] = getCallSites(),
): string | undefined {
  const external = callSites
    .map(site => ({
      scriptName: site.scriptName,
      location: extractConfigLocation(site.scriptName),
    }))
    .filter(
      (site): site is { scriptName: string; location: string } =>
        site.scriptName !== null
        && site.scriptName !== undefined
        && site.location !== undefined
        && !isInternalScript(site.scriptName),
    )
  const preferred = external.find(site => isConfigFrame(site.scriptName, site.location))
  return (preferred ?? external[0])?.location
}

/** True only for an exact `--type-aware` token before the first `--` separator. */
export function hasTypeAwareFlag(args: readonly string[] = process.argv.slice(2)): boolean {
  for (const arg of args) {
    if (arg === '--') {
      break
    }
    if (arg === '--type-aware') {
      return true
    }
  }
  return false
}

function fileRevision(location: string): string | undefined {
  const stat = statSync(location, { bigint: true, throwIfNoEntry: false })
  if (!stat) {
    return undefined
  }
  return `${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`
}

/** Records an explicit setting for a location, or evicts it when the option is omitted. */
function recordTypeAware(location: string | undefined, value: boolean | undefined): void {
  if (!location) {
    return
  }
  const key = normalizeConfigLocation(location)
  const entries = registry()
  if (value === undefined) {
    entries.delete(key)
    return
  }
  entries.set(key, { value, revision: fileRevision(key) ?? '' })
}

function ancestorDepth(directory: string): number {
  if (directory === '/' || directory === '') {
    return 0
  }
  return directory.split('/').length
}

function isStrictAncestorDirectory(candidate: string, current: string): boolean {
  if (candidate === current) {
    return false
  }
  const prefix = candidate.endsWith('/') ? candidate : `${candidate}/`
  return current.startsWith(prefix)
}

/** Resolves the nearest still-valid evaluated ancestor, evicting missing or revised entries. */
function lookupAncestorTypeAware(location: string): boolean | undefined {
  const current = normalizeConfigLocation(location)
  const currentDirectory = dirname(current)
  const entries = registry()
  const candidates = [...entries.entries()]
    .filter(([key]) => isStrictAncestorDirectory(dirname(key), currentDirectory))
    .sort((left, right) => {
      const depthDifference = ancestorDepth(dirname(right[0])) - ancestorDepth(dirname(left[0]))
      return depthDifference || left[0].localeCompare(right[0])
    })

  let found: boolean | undefined
  for (const [key, entry] of candidates) {
    const revision = fileRevision(key)
    if (revision === undefined || revision !== entry.revision) {
      entries.delete(key)
      continue
    }
    if (found === undefined) {
      found = entry.value
    }
  }
  return found
}

/**
 * Updates the shared registry and resolves conditional semantic rule selection.
 *
 * Explicit root settings win over defaults, and an exact `--type-aware` token before `--`
 * overrides a disabled setting. `typeCheck` is deliberately not part of this decision.
 */
export function selectTypeAware(
  location: string | undefined,
  configured: boolean | undefined,
  args: readonly string[] = process.argv.slice(2),
): boolean {
  recordTypeAware(location, configured)
  if (hasTypeAwareFlag(args)) {
    return true
  }
  if (configured !== undefined) {
    return configured
  }
  if (!location) {
    return false
  }
  return lookupAncestorTypeAware(location) === true
}
