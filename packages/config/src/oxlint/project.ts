import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

/** The manifest fields used for project-relative detection. */
export interface PackageManifest {
  type?: string
  dependencies?: Record<string, unknown>
  devDependencies?: Record<string, unknown>
}

const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies'] as const

function isPackageManifest(value: unknown): value is PackageManifest {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Walks upward from `startDirectory` to the nearest package manifest. */
function findNearestManifest(startDirectory: string): PackageManifest | undefined {
  let directory = resolve(startDirectory)
  while (true) {
    const candidate = join(directory, 'package.json')
    if (existsSync(candidate)) {
      const manifest: unknown = JSON.parse(readFileSync(candidate, 'utf8'))
      if (!isPackageManifest(manifest)) {
        throw new Error(`Invalid package manifest: ${candidate}`)
      }
      return manifest
    }
    const parent = dirname(directory)
    if (parent === directory) {
      return undefined
    }
    directory = parent
  }
}

/** Resolves the manifest owning the calling configuration file. */
export function resolveProject(configLocation: string | undefined): PackageManifest {
  return configLocation == null || configLocation === '' ? {} : (findNearestManifest(dirname(configLocation)) ?? {})
}

/** Whether `name` is a direct dependency or devDependency of the manifest. */
export function hasDirectDependency(manifest: PackageManifest, name: string): boolean {
  return DEPENDENCY_FIELDS.some((field) => {
    const dependencies: unknown = manifest[field]
    return typeof dependencies === 'object' && dependencies !== null && Object.hasOwn(dependencies, name)
  })
}
