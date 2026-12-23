import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const benchmarkDirectory = fileURLToPath(new URL('.', import.meta.url))
const rootDirectory = fileURLToPath(new URL('..', import.meta.url))

function read(path: string): string {
  return readFileSync(path, 'utf8')
}

describe('the benchmark workspace wiring', () => {
  it('is a private, unpublished workspace member with pinned dependencies', () => {
    const manifest = JSON.parse(read(`${benchmarkDirectory}package.json`)) as {
      private?: boolean
      publishConfig?: unknown
      devDependencies?: Record<string, string>
    }
    const rootManifest = JSON.parse(read(`${rootDirectory}package.json`)) as {
      workspaces?: { packages?: string[] }
    }

    expect(manifest.private).toBe(true)
    expect(manifest.publishConfig).toBeUndefined()
    expect(manifest.devDependencies).toEqual({
      '@lumirelle/linter-config': 'workspace:*',
      'oxlint': '1.98.0',
      'tsrs': '7.1.0',
    })
    expect(rootManifest.workspaces?.packages).toContain('benchmark')
  })

  it('provides a documented mise task with a build prerequisite', () => {
    const mise = read(`${rootDirectory}mise.toml`)
    const benchmarkTask = mise.slice(
      mise.indexOf('[tasks.benchmark]'),
      mise.indexOf('[tasks.', mise.indexOf('[tasks.benchmark]') + 1),
    )

    expect(benchmarkTask).toContain('[tasks.benchmark]')
    expect(benchmarkTask).toContain('depends = "build"')
    expect(benchmarkTask).toContain('benchmark/index.ts')

    const readme = read(`${benchmarkDirectory}README.md`)
    expect(readme).toContain('mise run benchmark')
    expect(readme).toContain('mise run benchmark -- --smoke')
    expect(readme).toContain('benchmark/evidence.json')
    expect(readme).toMatch(/semantic/iu)
    expect(readme).toMatch(/nested/iu)
    expect(readme).toMatch(/threshold/iu)
  })

  it('wires benchmark type-checking, Knip and Vitest around the workspace', () => {
    expect(read(`${benchmarkDirectory}tsconfig.json`)).toContain('"include": ["**/*.ts"]')
    expect(read(`${rootDirectory}tsconfig.json`)).toContain('./benchmark/tsconfig.json')
    expect(read(`${rootDirectory}knip.jsonc`)).toContain('"benchmark":')
    expect(read(`${rootDirectory}vitest.config.ts`)).toContain('benchmark/fixtures/**')
  })
})
