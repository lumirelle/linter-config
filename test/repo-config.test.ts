import type { OxlintConfig } from 'oxlint'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))
const resolver = createRequire(join(root, 'package.json'))
const oxlintBin = join(dirname(resolver.resolve('oxlint/package.json')), 'bin', 'oxlint')

async function repositoryConfig(): Promise<OxlintConfig> {
  const module = (await import(pathToFileURL(join(root, 'oxlint.config.ts')).href)) as {
    default: PromiseLike<OxlintConfig>
  }
  return module.default
}

describe("the repository's native self-hosting configuration", () => {
  it('uses the public Root entry with explicit root options and fixture ignores', async () => {
    const source = readFileSync(join(root, 'oxlint.config.ts'), 'utf8')
    expect(source).toContain("from '@lumirelle/linter-config'")
    expect(source).not.toContain('linter.config')
    expect(source).not.toContain('dist/')

    const config = await repositoryConfig()
    expect(config.options).toEqual({ typeAware: true, typeCheck: true })
    expect(config.categories).toEqual({ correctness: 'off' })
    expect(config.ignorePatterns).toEqual(
      expect.arrayContaining([
        '/**/dist',
        '/**/node_modules',
        '/packages/config/test/fixtures/**',
        '/playground/*/src/**',
      ]),
    )
  })

  it('lints the repository cleanly with warnings denied', () => {
    const result = spawnSync(
      process.execPath,
      [
        oxlintBin,
        '--config',
        join(root, 'oxlint.config.ts'),
        '--type-aware',
        '--deny-warnings',
        '.',
      ],
      {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      },
    )

    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0)
  })
})
