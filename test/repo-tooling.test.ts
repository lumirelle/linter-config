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
      workspaces?: { catalogs?: Record<string, Record<string, string>> }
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
})
