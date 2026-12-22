import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const PACKAGE_ROOT = fileURLToPath(new URL('../', import.meta.url))
const OXLINT_BIN = join(
  dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
  'bin',
  'oxlint',
)

const scratch = mkdtempSync(join(tmpdir(), 'lumirelle-packed-'))

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true })
})

function runNpmPack(): string {
  const destination = join(scratch, 'pack')
  mkdirSync(destination, { recursive: true })
  const command = `npm pack --json --pack-destination "${destination}"`
  const result = spawnSync(command, {
    cwd: PACKAGE_ROOT,
    encoding: 'utf8',
    shell: true,
  })
  if (result.status !== 0) {
    throw new Error(`npm pack failed: ${result.stderr}${result.stdout}`)
  }
  const start = result.stdout.indexOf('[')
  const report = JSON.parse(result.stdout.slice(start)) as { filename: string }[]
  return join(destination, report[0]!.filename)
}

function linkDependency(consumer: string, name: string): void {
  const link = join(consumer, 'node_modules', name)
  if (name.startsWith('@')) {
    mkdirSync(dirname(link), { recursive: true })
  }
  const target = join(PACKAGE_ROOT, 'node_modules', name)
  symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir')
}

describe('the packed package artifact', () => {
  it('includes the alpha README and imports and lints from an external consumer fixture', () => {
    const tarball = runNpmPack()
    const consumer = join(scratch, 'consumer')
    const packageDirectory = join(consumer, 'node_modules', '@lumirelle', 'linter-config')
    mkdirSync(packageDirectory, { recursive: true })
    const extract = spawnSync(
      'tar',
      ['-xzf', tarball, '-C', packageDirectory, '--strip-components=1'],
      { encoding: 'utf8' },
    )
    expect(extract.status, extract.stderr).toBe(0)

    const readme = readFileSync(join(packageDirectory, 'README.md'), 'utf8')
    const caution =
      '> [!CAUTION]\n> This major version is still in alpha testing. Its API and default rules may change.'
    const cautionIndex = readme.indexOf(caution)
    const intro = readme.slice(0, readme.indexOf('## '))
    expect(cautionIndex).toBeGreaterThan(-1)
    expect(readme.indexOf('## Install')).toBeGreaterThan(cautionIndex)
    expect(intro).toMatch(/Oxlint configuration, designed for use with Oxfmt/u)
    expect(intro).toMatch(/optional ESLint extension/u)
    expect(intro).toMatch(/neither shipped nor required/u)
    expect(readme).toContain(
      'https://github.com/lumirelle/linter-config/blob/main/docs/guide/configuration.md',
    )
    expect(readme).toContain(
      'https://github.com/lumirelle/linter-config/blob/main/docs/guide/migration.md',
    )

    for (const dependency of ['oxlint', 'oxlint-flat-config', '@oxlint-flat-config']) {
      linkDependency(consumer, dependency)
    }

    writeFileSync(
      join(consumer, 'package.json'),
      JSON.stringify({ name: 'packed-consumer', private: true, type: 'module' }, null, 2),
    )
    mkdirSync(join(consumer, 'src'), { recursive: true })
    writeFileSync(
      join(consumer, 'oxlint.config.ts'),
      `import oxlint, { oxlint as named } from '@lumirelle/linter-config'

if (oxlint !== named) {
  throw new Error('default and named exports differ')
}

export default oxlint()
`,
    )
    writeFileSync(join(consumer, 'src/bad.js'), 'debugger\nexport const value = 1\n')
    writeFileSync(join(consumer, 'src/clean.js'), 'export const value = 1\n')

    const result = spawnSync(process.execPath, [OXLINT_BIN, '--format', 'json', 'src'], {
      cwd: consumer,
      encoding: 'utf8',
    })
    expect(result.stderr).toBe('')
    expect(result.status).toBe(1)
    const start = result.stdout.indexOf('{')
    const report = JSON.parse(result.stdout.slice(start)) as {
      number_of_files: number
      diagnostics: { filename: string; code?: string; severity: string }[]
    }
    expect(report.number_of_files).toBe(2)
    expect(report.diagnostics).toHaveLength(1)
    expect(report.diagnostics.map(diagnostic => [diagnostic.filename, diagnostic.code])).toEqual([
      ['src/bad.js', 'eslint(no-debugger)'],
    ])
  })
})
