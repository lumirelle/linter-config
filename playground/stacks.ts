import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { OxlintConfig } from 'oxlint'
import { isJsonObject, parseJsonChecked } from '../scripts/json'

const PLAYGROUND_DIRECTORY = import.meta.dirname

/**
 * The nine Stack names of the native example set.
 *
 * Registering a Stack needs no edit here or in a separate list: a directory `playground/<name>`
 * carrying a `package.json` is registered.
 */
export const STACK_NAMES = [
  'astro',
  'javascript',
  'monorepo',
  'next',
  'node',
  'react',
  'svelte',
  'typescript',
  'vue',
] as const

/** The fields a Stack example's manifest is read for. */
export interface StackManifest {
  name?: string
  private?: boolean
  type?: string
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  [key: string]: unknown
}

function isStackManifest(value: unknown): value is StackManifest {
  return isJsonObject(value)
}

interface StackConfigModule {
  default: OxlintConfig | PromiseLike<OxlintConfig>
}

function isStackConfigModule(value: unknown): value is StackConfigModule {
  return typeof value === 'object' && value !== null && 'default' in value
}

/** One runnable Stack example directory. */
export interface StackExample {
  name: string
  directory: string
  manifest: StackManifest
  configPath: string
}

/** The Stack example catalog for one playground root. */
export interface StackCatalog {
  directory: string
  list: () => Promise<StackExample[]>
  resolve: (name: string) => Promise<StackExample>
}

/** Creates an independent catalog rooted at `directory`, defaulting to this playground. */
export function createStackCatalog(directory = PLAYGROUND_DIRECTORY): StackCatalog {
  return {
    directory,
    list: async () => discoverStacks(directory),
    resolve: async (name): Promise<StackExample> => {
      const examples = await discoverStacks(directory)
      const match = examples.find((example) => example.name === name)
      if (!match) {
        const registered = examples
          .map((example) => example.name)
          .toSorted()
          .join(', ')
        throw new Error(`Unknown example stack "${name}". Registered stacks: ${registered}`)
      }
      return match
    },
  }
}

/** Every currently registered Stack example, sorted by name. */
export async function listStackExamples(): Promise<StackExample[]> {
  return createStackCatalog().list()
}

/** Resolves one registered Stack example by directory name. */
export async function resolveStackExample(name: string): Promise<StackExample> {
  return createStackCatalog().resolve(name)
}

/**
 * Reads a Stack example's exported Oxlint configuration.
 *
 * The config may default-export the awaitable Composer returned by the factory, so it is awaited
 * here the same way Oxlint loads the module.
 */
export async function loadStackConfig(example: StackExample): Promise<OxlintConfig> {
  const module: unknown = await import(pathToFileURL(example.configPath).href)
  if (!isStackConfigModule(module)) {
    throw new Error(`Stack example "${example.name}" does not export an Oxlint configuration.`)
  }
  return module.default
}

async function discoverStacks(directory: string): Promise<StackExample[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const examples: Promise<StackExample>[] = []
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === 'node_modules') {
      continue
    }
    const stackDirectory = join(directory, entry.name)
    const manifestPath = join(stackDirectory, 'package.json')
    if (!existsSync(manifestPath)) {
      continue
    }
    examples.push(loadExample(entry.name, stackDirectory, manifestPath))
  }
  const stacks = await Promise.all(examples)
  return stacks.toSorted((left, right) => left.name.localeCompare(right.name))
}

async function loadExample(name: string, stackDirectory: string, manifestPath: string): Promise<StackExample> {
  let manifest: StackManifest
  try {
    manifest = parseJsonChecked(await readFile(manifestPath, 'utf8'), isStackManifest)
  } catch (error) {
    throw new Error(
      `Cannot read the manifest of Stack example "${name}": ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    )
  }
  return {
    name,
    directory: stackDirectory,
    manifest,
    configPath: join(stackDirectory, 'oxlint.config.ts'),
  }
}
