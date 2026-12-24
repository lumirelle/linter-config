import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isJsonObject, parseJsonChecked } from '../scripts/json'

const benchmarkDirectory = fileURLToPath(new URL('.', import.meta.url))
const rootDirectory = fileURLToPath(new URL('..', import.meta.url))

function read(path: string): string {
  return readFileSync(path, 'utf8')
}

interface WorkspaceManifest {
  private?: boolean
  publishConfig?: unknown
  devDependencies?: Record<string, string>
  workspaces?: { packages?: string[] }
}

function isWorkspaceManifest(value: unknown): value is WorkspaceManifest {
  return isJsonObject(value)
}

describe('the benchmark workspace wiring', () => {
  it('is a private, unpublished workspace member with pinned dependencies', () => {
    const manifest = parseJsonChecked(read(`${benchmarkDirectory}package.json`), isWorkspaceManifest)
    const rootManifest = parseJsonChecked(read(`${rootDirectory}package.json`), isWorkspaceManifest)

    expect(manifest.private).toBe(true)
    expect(manifest.publishConfig).toBeUndefined()
    expect(manifest.devDependencies).toStrictEqual({
      '@lumirelle/linter-config': 'workspace:*',
      oxfmt: 'catalog:check',
      oxlint: '1.98.0',
      tsrs: '7.1.0',
    })
    expect(rootManifest.workspaces?.packages).toContain('benchmark')
  })

  it('provides a documented mise task with a build prerequisite', () => {
    const rootMise = read(`${rootDirectory}mise.toml`)
    const rootBenchmarkTask = rootMise.slice(
      rootMise.indexOf('[tasks.benchmark]'),
      rootMise.indexOf('[tasks.', rootMise.indexOf('[tasks.benchmark]') + 1),
    )
    const benchmarkMise = read(`${benchmarkDirectory}mise.toml`)

    expect(rootBenchmarkTask).toContain('[tasks.benchmark]')
    expect(rootBenchmarkTask).toContain('depends = "build"')
    expect(rootBenchmarkTask).toContain('//benchmark:benchmark')
    expect(benchmarkMise).toContain('[tasks.benchmark]')
    expect(benchmarkMise).toContain('nub index.ts')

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
