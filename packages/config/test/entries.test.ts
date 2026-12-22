import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../', import.meta.url))

const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<
  string,
  unknown
> & {
  exports: Record<string, unknown>
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  peerDependenciesMeta?: Record<string, unknown>
  files?: string[]
}

describe('package entries', () => {
  it('exports only the Root entry and package.json', () => {
    expect(Object.keys(packageJson.exports).toSorted()).toEqual(['.', './package.json'])
  })

  it('points the Root entry at the built index, and keeps no bare module/typings fields', () => {
    expect(packageJson.exports['.']).toEqual({
      import: { types: './dist/index.d.mts', default: './dist/index.mjs' },
    })
    expect(packageJson.module).toBeUndefined()
    expect(packageJson.types).toBeUndefined()
    expect(packageJson.main).toBeUndefined()
  })

  it('ships dist, the license and the package manifest', () => {
    expect(packageJson.files).toEqual(['LICENSE.md', 'dist'])
  })

  it('requires Oxlint as a non-optional peer and keeps only runtime dependencies the native package uses', () => {
    expect(packageJson.peerDependencies).toEqual({ oxlint: '>=1.98.0' })
    expect(packageJson.peerDependenciesMeta).toBeUndefined()
    const dependencies = packageJson.dependencies ?? {}
    expect(Object.keys(dependencies).toSorted()).toEqual([
      '@oxlint-flat-config/composer',
      'oxlint-flat-config',
    ])
    for (const value of Object.values(dependencies)) {
      expect(typeof value).toBe('string')
    }
  })

  it('exports both factory spellings from the built Root entry', async () => {
    expect(existsSync(join(root, 'dist/index.mjs'))).toBe(true)
    const module = (await import('@lumirelle/linter-config')) as {
      default: () => PromiseLike<unknown>
      oxlint: () => PromiseLike<unknown>
    }

    expect(typeof module.default).toBe('function')
    expect(module.oxlint).toBe(module.default)
    await expect(module.default()).resolves.toBeTypeOf('object')
  })

  it('declares the public option types and factory at the Root entry', () => {
    const declarations = readFileSync(join(root, 'dist/index.d.mts'), 'utf8')
    for (const name of [
      'BlockName',
      'Composer',
      'ConfigInput',
      'JsxOptions',
      'ModuleOptions',
      'OxlintOptions',
      'RuleConfig',
      'Rules',
      'TargetOptions',
      'TypeScriptOptions',
    ]) {
      expect(declarations, name).toContain(name)
    }
    expect(declarations).toContain('declare function oxlint')
    expect(declarations).toContain('oxlint as default')
    expect(declarations).not.toContain('ModuleId')
    expect(declarations).not.toContain('function eslint')
  })
})
