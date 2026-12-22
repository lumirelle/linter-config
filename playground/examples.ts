import type { OxlintConfig } from 'oxlint'
import { existsSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/**
 * The directory holding the examples.
 *
 * This module lives in `playground/`, so the registry never needs a hand-maintained list: an
 * example is the directory `playground/<flavor>/<stack>` that carries a `package.json`. Direct
 * `playground/<stack>/package.json` directories belong to the native Stack catalog instead.
 */
const PLAYGROUND_DIRECTORY = import.meta.dirname

/** The linter dimension of a surviving legacy example. */
export type Flavor = 'oxlint'

/** Every flavor, in the order a stack's examples are resolved and printed. */
const FLAVORS: readonly Flavor[] = ['oxlint']

/** One example directory, before its config module is imported. */
interface ExampleLocation {
  flavor: Flavor
  stack: string
  directory: string
}

/** An example as the runner and the integration tests consume it. */
export interface Example {
  /** The example's public name, `<flavor>/<stack>`; what `mise run play` takes. */
  name: string
  /** The linter dimension of the example. */
  flavor: Flavor
  /** The technology snapshot the example demonstrates. */
  stack: string
  /** Absolute path of the example package. */
  directory: string
  /** The Oxlint configuration awaited from the example's `oxlint.config.ts`. */
  oxlint?: OxlintConfig
}

/**
 * Every stack the playground ships, sorted.
 *
 * A stack is the technology snapshot dimension of an example: it is the one name that groups the
 * flavors showing the same snapshot, and it is what `mise run play` expands into them.
 */
export async function listStacks(): Promise<string[]> {
  return stackNames(await discoverExamples())
}

/**
 * Every example name, sorted.
 *
 * The name is `<flavor>/<stack>`, and no list anywhere holds it: the directory is the registration,
 * so a stack that starts shipping a flavor needs no edit outside its own directories.
 */
export async function listExamples(): Promise<string[]> {
  return exampleNames(await discoverExamples())
}

/**
 * Load one example's config module.
 *
 * The config module imports the package's public Root entry, so resolving an example doubles as an
 * export smoke test: a broken export or a missing peer throws here.
 *
 * @throws when no example has that name, naming every valid one
 */
export async function resolveExample(name: string): Promise<Example> {
  const locations = await discoverExamples()
  const location = locations.find(candidate => nameOf(candidate) === name)
  if (!location) {
    throw unknownExample(name, locations)
  }
  return load(location)
}

/**
 * One stack's examples, in flavor order.
 *
 * @throws when no stack has that name, naming every valid one
 */
export async function resolveStack(stack: string): Promise<Example[]> {
  const locations = await discoverExamples()
  const matches = locations.filter(location => location.stack === stack)
  if (matches.length === 0) {
    throw unknownStack(stack, locations)
  }
  const ordered = FLAVORS.flatMap(flavor => matches.filter(location => location.flavor === flavor))
  return Promise.all(ordered.map(async example => load(example)))
}

/**
 * Every example directory.
 *
 * Stack examples live directly under `playground/<stack>` and are skipped here. Flavor directories
 * group examples below `playground/<flavor>/<stack>`. `node_modules` is skipped wherever it appears.
 */
async function discoverExamples(): Promise<ExampleLocation[]> {
  const locations: ExampleLocation[] = []
  for (const entry of await exampleDirectories(PLAYGROUND_DIRECTORY)) {
    const entryDirectory = join(PLAYGROUND_DIRECTORY, entry)
    if (existsSync(join(entryDirectory, 'package.json'))) {
      continue
    }
    const flavor = FLAVORS.find(candidate => candidate === entry)
    const grouped = await exampleDirectories(entryDirectory)
    if (!flavor) {
      if (grouped.length > 0) {
        throw new Error(
          `Unknown flavor "${entry}" under playground/. Valid flavors: ${FLAVORS.join(', ')}`,
        )
      }
      continue
    }

    const flavorDirectory = join(PLAYGROUND_DIRECTORY, entry)
    for (const stack of grouped) {
      const stackDirectory = join(flavorDirectory, stack)
      if (existsSync(join(stackDirectory, 'package.json'))) {
        locations.push({ flavor, stack, directory: stackDirectory })
      }
    }
  }
  return locations
}

/** The directories under `directory`, skipping the install artifacts every example carries. */
async function exampleDirectories(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  return entries
    .filter(entry => entry.isDirectory() && entry.name !== 'node_modules')
    .map(entry => entry.name)
}

/** Load one location's Oxlint config module. */
async function load(location: ExampleLocation): Promise<Example> {
  const { directory, flavor, stack } = location
  const oxlint = await optionalEmission<OxlintConfig>(join(directory, 'oxlint.config.ts'))

  return {
    name: nameOf(location),
    flavor,
    stack,
    directory,
    ...(oxlint ? { oxlint } : {}),
  }
}

/** An example's public name. */
function nameOf(location: ExampleLocation): string {
  return `${location.flavor}/${location.stack}`
}

/** Every stack name the locations group, sorted. */
function stackNames(locations: readonly ExampleLocation[]): string[] {
  return [...new Set(locations.map(location => location.stack))].toSorted()
}

/** Every example name the locations name, sorted. */
function exampleNames(locations: readonly ExampleLocation[]): string[] {
  return locations.map(location => nameOf(location)).toSorted()
}

/** The failure for an example name the playground does not ship. */
function unknownExample(name: string, locations: ExampleLocation[]): Error {
  return new Error(
    `Unknown example "${name}". Valid examples: ${exampleNames(locations).join(', ')}`,
  )
}

/** The failure for a stack the playground does not ship. */
function unknownStack(stack: string, locations: ExampleLocation[]): Error {
  return new Error(`Unknown stack "${stack}". Valid stacks: ${stackNames(locations).join(', ')}`)
}

/**
 * The configuration a config module default-exports, or nothing when the flavor ships no module.
 *
 * The factory is thenable, so a consumer's config exports it without a top-level await; this is
 * where the registry awaits it.
 */
async function optionalEmission<T>(path: string): Promise<T | undefined> {
  if (!existsSync(path)) {
    return undefined
  }
  const module = await importModule<{ default: PromiseLike<T> }>(path)
  return module.default
}

/** Import a module by file path, with the type the caller expects from it. */
async function importModule<T>(path: string): Promise<T> {
  return (await import(pathToFileURL(path).href)) as T
}
