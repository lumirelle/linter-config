import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createCorpus } from './corpus'
import { assertNoInheritedConfigs, createCorpusFixture, findInheritedConfig, resolveBuiltProject } from './fixture'

const temporaryDirectories: string[] = []

function temporaryDirectory(prefix: string): string {
  const path = join(realpathSync(tmpdir()), prefix)
  const directory = realpathSync(mkdtempSync(path))
  temporaryDirectories.push(directory)
  return directory
}

describe('benchmark fixture isolation and construction', () => {
  afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, { recursive: true, force: true, maxRetries: 4 })
    }
  })

  it('finds the nearest inherited Oxlint configuration in an ancestor', () => {
    const root = temporaryDirectory('bench-inherited-')
    const child = join(root, 'child', 'grandchild')
    mkdirSync(child, { recursive: true })
    const ancestorConfig = join(root, 'oxlint.config.ts')
    writeFileSync(ancestorConfig, 'export default {}\n')
    const nearerConfig = join(root, 'child', '.oxlintrc.json')
    writeFileSync(nearerConfig, '{}\n')

    expect(findInheritedConfig(child)).toBe(nearerConfig)
    expect(findInheritedConfig(temporaryDirectory('bench-clean-'))).toBeUndefined()
  })

  it('fails visibly when an ancestor would contribute inherited settings', () => {
    const root = temporaryDirectory('bench-inherited-error-')
    const child = join(root, 'child')
    mkdirSync(child, { recursive: true })
    const config = join(root, 'oxlint.config.ts')
    writeFileSync(config, 'export default {}\n')

    expect(() => {
      assertNoInheritedConfigs(child)
    }).toThrow(`Inherited Oxlint configuration would affect the benchmark fixture: ${config}`)
  })

  it('resolves the built public Root entry and fails clearly when it is missing', () => {
    const project = resolveBuiltProject()

    expect(project.entryPath.endsWith(join('packages', 'config', 'dist', 'index.mjs'))).toBe(true)
    expect(existsSync(project.entryPath)).toBe(true)
    expect(project.version).not.toBe('')
  })

  it('writes an identical consumer fixture and removes its scratch tree cleanly', () => {
    const parent = temporaryDirectory('bench-fixture-')
    const sources = createCorpus(1)
    const project = resolveBuiltProject()
    const fixture = createCorpusFixture(parent, 'fixture', sources, project.packageDirectory)

    const manifest = readFileSync(join(fixture.directory, 'package.json'), 'utf8')
    expect(JSON.parse(manifest)).toStrictEqual({
      type: 'module',
      devDependencies: { typescript: '*', react: '*', vue: '*', vitest: '*' },
    })
    for (const name of sources.keys()) {
      expect(existsSync(join(fixture.directory, 'src', name))).toBe(true)
    }
    expect(
      existsSync(join(fixture.directory, 'node_modules', '@lumirelle', 'linter-config', 'dist', 'index.mjs')),
    ).toBe(true)

    fixture.remove()
    expect(existsSync(fixture.directory)).toBe(false)
    expect(existsSync(project.entryPath)).toBe(true)
  })
})
