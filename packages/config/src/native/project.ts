import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { findCallerConfigLocation } from './semantic'

/** The manifest fields used for project-relative detection. */
export interface PackageManifest {
  type?: string
  dependencies?: Record<string, unknown>
  devDependencies?: Record<string, unknown>
  peerDependencies?: Record<string, unknown>
}

export interface ProjectContext {
  /** Normalized location of the configuration file that called the factory, when found. */
  configFile?: string
  /** Directory of the nearest package manifest, when one exists. */
  manifestDirectory?: string
  manifest: PackageManifest
}

const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies'] as const

/** Walks upward from `startDirectory` to the nearest package manifest. */
function findNearestManifest(
  startDirectory: string,
): { directory: string; manifest: PackageManifest } | undefined {
  let directory = resolve(startDirectory)
  while (true) {
    const candidate = join(directory, 'package.json')
    if (existsSync(candidate)) {
      return {
        directory,
        manifest: JSON.parse(readFileSync(candidate, 'utf8')) as PackageManifest,
      }
    }
    const parent = dirname(directory)
    if (parent === directory) {
      return undefined
    }
    directory = parent
  }
}

/** Resolves the owning manifest for a configuration file without crawling workspaces. */
function resolveProjectFromConfigFile(configFile: string): ProjectContext {
  const nearest = findNearestManifest(dirname(configFile))
  return {
    configFile,
    manifestDirectory: nearest?.directory,
    manifest: nearest?.manifest ?? {},
  }
}

/** Resolves the project of the configuration file that is calling the factory. */
export function resolveProject(
  configLocation: string | undefined = findCallerConfigLocation(),
): ProjectContext {
  return configLocation ? resolveProjectFromConfigFile(configLocation) : { manifest: {} }
}

/** Whether `name` is a direct dependency, devDependency or peerDependency of the manifest. */
export function hasDirectDependency(manifest: PackageManifest, name: string): boolean {
  return DEPENDENCY_FIELDS.some(field => {
    const dependencies = manifest[field]
    return (
      typeof dependencies === 'object' && dependencies !== null && Object.hasOwn(dependencies, name)
    )
  })
}
