import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lintStackExample } from '../../playground/stack-harness'
import { listStackExamples, loadStackConfig, STACK_NAMES } from '../../playground/stacks'

const EXAMPLES = await listStackExamples()

describe('the registered Stack examples', () => {
  it('uses only supported Stack names', () => {
    for (const example of EXAMPLES) {
      expect([...STACK_NAMES], example.name).toContain(example.name)
    }
  })

  it.each(EXAMPLES)('$name ships a loadable native Oxlint configuration', async example => {
    expect(existsSync(example.configPath), `${example.name} config`).toBe(true)
    expect(example.manifest.private, `${example.name} private`).toBe(true)
    expect(example.manifest.name, `${example.name} package name`).toBe(
      `@lumirelle/example-${example.name}`,
    )
    const manifestText = await readFile(join(example.directory, 'package.json'), 'utf8')
    const manifest = JSON.parse(manifestText) as { devDependencies?: Record<string, string> }
    expect(manifest.devDependencies?.['@lumirelle/linter-config']).toBeDefined()
    expect(manifest.devDependencies?.oxlint).toBeDefined()
    await expect(loadStackConfig(example)).resolves.toBeTypeOf('object')
  })

  it.each(EXAMPLES)('$name lints clean with real Oxlint and built package exports', example => {
    const result = lintStackExample(example)

    expect(result.status).toBe(0)
    expect(result.files).toBeGreaterThan(0)
    expect(result.diagnostics).toEqual([])
  })
})
