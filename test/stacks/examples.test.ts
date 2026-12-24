import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lintStackExample } from '../../playground/stack-harness'
import { listStackExamples, loadStackConfig, STACK_NAMES } from '../../playground/stacks'
import { isJsonObject, parseJsonChecked } from '../../scripts/json'

const EXAMPLES = await listStackExamples()

interface ExampleManifest {
  devDependencies?: Record<string, string>
}

function isExampleManifest(value: unknown): value is ExampleManifest {
  return isJsonObject(value)
}

describe('the registered Stack examples', () => {
  it('contains exactly the nine supported Stack names', () => {
    expect(EXAMPLES.map((example) => example.name)).toStrictEqual([...STACK_NAMES].toSorted())
  })

  it.each(EXAMPLES)('$name ships a loadable native Oxlint configuration', async (example) => {
    expect(existsSync(example.configPath), `${example.name} config`).toBe(true)
    expect(example.manifest.private, `${example.name} private`).toBe(true)
    expect(example.manifest.name, `${example.name} package name`).toBe(`@lumirelle/example-${example.name}`)
    const manifestText = await readFile(join(example.directory, 'package.json'), 'utf8')
    const manifest = parseJsonChecked(manifestText, isExampleManifest)
    expect(manifest.devDependencies?.['@lumirelle/linter-config']).toBeDefined()
    expect(manifest.devDependencies?.oxlint).toBeDefined()
    await expect(loadStackConfig(example)).resolves.toBeTypeOf('object')
  })

  it.each(EXAMPLES)('$name lints clean with real Oxlint and built package exports', (example) => {
    const result = lintStackExample(example)

    expect(result.status).toBe(0)
    expect(result.files).toBeGreaterThan(0)
    expect(result.diagnostics).toStrictEqual([])
  })
})
