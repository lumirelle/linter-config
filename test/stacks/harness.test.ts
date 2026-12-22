import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { lintStackExample, runCleanStackGate } from '../../playground/stack-harness'
import { createStackCatalog, loadStackConfig } from '../../playground/stacks'

const created: string[] = []

function scratchPlayground(): string {
  const directory = mkdtempSync(join(tmpdir(), 'lumirelle-stack-harness-'))
  created.push(directory)
  return directory
}

function writeSource(root: string, name: string, contents: string): string {
  const directory = join(root, name)
  mkdirSync(join(directory, 'src'), { recursive: true })
  writeFileSync(
    join(directory, 'package.json'),
    JSON.stringify({ name: `@lumirelle/example-${name}`, private: true, type: 'module' }),
  )
  writeFileSync(
    join(directory, 'oxlint.config.ts'),
    'export default { rules: { "no-debugger": "error" } }\n',
  )
  writeFileSync(join(directory, 'src', 'index.js'), contents)
  return directory
}

afterEach(() => {
  for (const directory of created.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('the shared Stack harness', () => {
  it('loads the configuration an example exports through its default export', async () => {
    const root = scratchPlayground()
    const directory = writeSource(root, 'javascript', 'export const value = 1\n')
    const [example] = await createStackCatalog(root).list()

    const config = await loadStackConfig(example!)

    expect(config).toEqual({ rules: { 'no-debugger': 'error' } })
    expect(example!.directory).toBe(directory)
  })

  it('lints a clean stack with real Oxlint and reports the examined files', async () => {
    const root = scratchPlayground()
    writeSource(root, 'javascript', 'export const value = 1\n')
    const [example] = await createStackCatalog(root).list()

    const result = lintStackExample(example!)

    expect(result.status).toBe(0)
    expect(result.files).toBeGreaterThan(0)
    expect(result.diagnostics).toEqual([])
  })

  it('surfaces a violation so a broken example cannot look clean', async () => {
    const root = scratchPlayground()
    writeSource(root, 'node', 'debugger\nexport const value = 1\n')
    const [example] = await createStackCatalog(root).list()

    const result = lintStackExample(example!)

    expect(result.status).toBe(1)
    expect(result.files).toBeGreaterThan(0)
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        file: 'src/index.js',
        ruleId: 'no-debugger',
        severity: 'error',
      }),
    ])
  })

  it('runs the clean gate over every registered stack in the catalog', async () => {
    const root = scratchPlayground()
    writeSource(root, 'javascript', 'export const value = 1\n')
    writeSource(root, 'typescript', 'export const value = 1\n')
    const catalog = createStackCatalog(root)

    const results = await runCleanStackGate(catalog)

    expect(results.map(result => result.name)).toEqual(['javascript', 'typescript'])
    expect(results.every(result => result.status === 0 && result.diagnostics.length === 0)).toBe(
      true,
    )
  })
})
