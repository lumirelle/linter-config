import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8')
}

describe('the repository upstream baseline', () => {
  it('is not registered, pinned, or synchronized by contributor tooling', () => {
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
    expect(manifest.devDependencies?.['@antfu/eslint-config']).toBeUndefined()
    for (const catalog of catalogs) {
      expect(catalog['@antfu/eslint-config']).toBeUndefined()
    }

    const taskFiles = [
      'mise.toml',
      'hk.pkl',
      ...readdirSync(join(root, '.github/workflows')).map(name => `.github/workflows/${name}`),
    ]
    for (const file of taskFiles) {
      expect(read(file), file).not.toMatch(/upstream:(?:check|diff)/)
    }
  })

  it('stages native rehearsal tasks, Stack workspace wiring and the formatter gate hook', () => {
    const manifest = JSON.parse(read('package.json')) as {
      workspaces?: { packages?: string[] }
    }
    const mise = read('mise.toml')
    const hk = read('hk.pkl')
    const tsconfig = read('tsconfig.node.json')
    const knip = read('knip.jsonc')

    expect(manifest.workspaces?.packages).toContain('playground/*')
    expect(mise).toContain('[tasks.rehearsal]')
    expect(mise).toContain('[tasks.formatter-gate]')
    expect(mise).toContain('[tasks."play:stacks"]')
    expect(mise).toContain('depends = "build"')
    expect(hk).toContain('["formatter-gate"]')
    expect(tsconfig).toContain('"scripts/**/*"')
    expect(tsconfig).toContain('"playground/*/oxlint.config.ts"')
    expect(knip).toContain('"playground/*":')
  })
})
