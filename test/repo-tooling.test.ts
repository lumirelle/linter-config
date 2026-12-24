import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8')
}

describe('the repository tooling after the native cutover', () => {
  it('retires the upstream baseline and legacy packages', () => {
    const manifest = JSON.parse(read('package.json')) as {
      devDependencies?: Record<string, string>
      workspaces?: {
        packages?: string[]
        catalogs?: Record<string, Record<string, string>>
      }
    }
    const catalogs = Object.values(manifest.workspaces?.catalogs ?? {})

    expect(existsSync(join(root, '.gitmodules'))).toBe(false)
    expect(existsSync(join(root, 'upstream'))).toBe(false)
    expect(existsSync(join(root, 'packages/plugins-eslint'))).toBe(false)
    expect(existsSync(join(root, 'packages/plugins-oxlint'))).toBe(false)
    expect(existsSync(join(root, 'packages/config/coverage.json'))).toBe(false)
    expect(existsSync(join(root, 'linter.config.ts'))).toBe(false)
    expect(existsSync(join(root, 'eslint.config.js'))).toBe(false)
    expect(existsSync(join(root, 'oxlint.config.native.ts'))).toBe(false)
    expect(existsSync(join(root, 'oxlint.config.ts'))).toBe(true)

    expect(manifest.devDependencies?.['@antfu/eslint-config']).toBeUndefined()
    expect(manifest.devDependencies?.eslint).toBeUndefined()
    for (const catalog of catalogs) {
      expect(catalog['@antfu/eslint-config']).toBeUndefined()
      expect(catalog.eslint).toBeUndefined()
    }

    const taskFiles = [
      'mise.toml',
      'hk.pkl',
      ...readdirSync(join(root, '.github/workflows')).map((name) => `.github/workflows/${name}`),
    ]
    for (const file of taskFiles) {
      const contents = read(file)
      expect(contents, file).not.toMatch(/upstream:(?:check|diff)/)
      expect(contents, file).not.toMatch(/eslint/i)
    }
  })

  it('keeps the native workspace, tasks, hooks and checkers wired', () => {
    const manifest = JSON.parse(read('package.json')) as {
      workspaces?: { packages?: string[] }
    }
    const mise = read('mise.toml')
    const hk = read('hk.pkl')
    const tsconfig = read('tsconfig.node.json')
    const knip = read('knip.jsonc')

    expect(manifest.workspaces?.packages).toEqual([
      'benchmark',
      'docs',
      'packages/*',
      'playground/*',
      'playground/*/*',
      'playground/monorepo/packages/*',
    ])
    expect(mise).toContain('[tasks.play]')
    expect(mise).not.toContain('play:stacks')
    expect(mise).toContain('//playground:play')
    expect(read('playground/mise.toml')).toContain('run-stacks.ts')
    expect(mise).not.toMatch(/flavor/i)
    expect(mise).not.toContain('[tasks.rehearsal]')
    expect(mise).not.toContain('[tasks.formatter-gate]')
    expect(mise).toContain('depends = "build"')
    expect(hk).toContain('["oxlint"]')
    expect(hk).not.toContain('["eslint"]')
    expect(hk).not.toContain('["formatter-gate"]')
    expect(tsconfig).toContain('"scripts/**/*"')
    expect(tsconfig).toContain('"playground/*/oxlint.config.ts"')
    expect(knip).not.toContain('oxlint.config.native.ts')
    expect(knip).not.toContain('playground/examples.ts')
    expect(knip).not.toContain('playground/index.ts')
    expect(knip).toContain('"playground/*":')
  })

  it('removes the remaining Flavor scaffolding and stale example wiring', () => {
    expect(existsSync(join(root, 'playground/oxlint'))).toBe(false)
    expect(existsSync(join(root, 'playground/examples.ts'))).toBe(false)
    expect(existsSync(join(root, 'playground/index.ts'))).toBe(false)
    expect(existsSync(join(root, 'test/examples'))).toBe(false)
    const playgroundReadme = read('playground/README.md')
    expect(playgroundReadme).not.toMatch(/Flavor|surviving/u)
    expect(playgroundReadme).not.toContain('mise run play typescript')
    expect(playgroundReadme).toContain('mise run play')
  })
})
