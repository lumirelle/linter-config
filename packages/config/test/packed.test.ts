import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const PACKAGE_ROOT = fileURLToPath(new URL('../', import.meta.url))
const OXLINT_VERSION = (createRequire(import.meta.url)('oxlint/package.json') as { version: string }).version

const scratch = mkdtempSync(join(tmpdir(), 'lumirelle-packed-'))

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true })
})

function runNub(args: string[], cwd: string): string {
  const command = ['nub', ...args].map((part) => `"${part.replaceAll('"', String.raw`\"`)}"`).join(' ')
  const result = spawnSync(command, {
    cwd,
    encoding: 'utf8',
    shell: true,
  })
  if (result.status !== 0) {
    throw new Error(`nub ${args.join(' ')} failed: ${result.stderr}${result.stdout}`)
  }
  return result.stdout
}

function packedManifestFromTarball(tarball: string): Record<string, unknown> {
  const result = spawnSync('tar', ['-xOf', tarball, 'package/package.json'], { encoding: 'utf8' })
  if (result.status !== 0) {
    throw new Error(`Could not read the tarball manifest: ${result.stderr}`)
  }
  return JSON.parse(result.stdout) as Record<string, unknown>
}

function packWithNub(): string {
  const destination = join(scratch, 'pack')
  mkdirSync(destination, { recursive: true })
  const stdout = runNub(['pack', '--json', '--pack-destination', destination], PACKAGE_ROOT)
  const report = JSON.parse(stdout.slice(stdout.indexOf('['))) as { filename: string }[]
  const filename = report[0]!.filename
  return isAbsolute(filename) ? filename : join(destination, filename)
}

describe('the packed package artifact', () => {
  it('installs the tarball and runs both tools from a consumer at the Oxfmt peer minimum', () => {
    const tarball = packWithNub()
    const packed = packedManifestFromTarball(tarball) as {
      name: string
      exports?: Record<string, unknown>
      dependencies?: Record<string, string>
      peerDependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }

    const dependencyFields = [packed.dependencies, packed.peerDependencies, packed.devDependencies].filter(
      (entries): entries is Record<string, string> => entries !== undefined,
    )
    for (const entries of dependencyFields) {
      for (const [name, specifier] of Object.entries(entries)) {
        expect(specifier, name).not.toMatch(/^(?:catalog|workspace):/u)
      }
    }
    expect(packed.dependencies, 'runtime dependencies').toBeDefined()
    expect(Object.keys(packed.dependencies!).length, 'runtime dependencies').toBeGreaterThan(0)
    for (const [name, specifier] of Object.entries(packed.dependencies!)) {
      expect(specifier, name).toMatch(/^\^?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u)
    }
    expect(Object.keys(packed.exports ?? {}).toSorted()).toEqual(['.', './package.json'])
    const minimumOxfmt = packed.peerDependencies?.oxfmt?.replace(/^>=/u, '')
    expect(minimumOxfmt).toMatch(/^\d+\.\d+\.\d+$/u)

    const consumer = join(scratch, 'consumer')
    mkdirSync(consumer, { recursive: true })
    writeFileSync(
      join(consumer, 'package.json'),
      JSON.stringify(
        {
          name: 'packed-consumer',
          private: true,
          type: 'module',
          dependencies: {
            [packed.name]: `file:${tarball.replaceAll('\\', '/')}`,
            oxfmt: minimumOxfmt,
            oxlint: OXLINT_VERSION,
          },
        },
        null,
        2,
      ),
    )
    runNub(['install', '--prefer-offline', '--ignore-scripts', '--dir', consumer], consumer)

    const consumerRequire = createRequire(join(consumer, 'package.json'))
    const consumerBin = (tool: 'oxlint' | 'oxfmt') =>
      join(dirname(consumerRequire.resolve(`${tool}/package.json`)), 'bin', tool)
    mkdirSync(join(consumer, 'src'), { recursive: true })
    writeFileSync(
      join(consumer, 'oxlint.config.ts'),
      `import { oxlint } from '@lumirelle/linter-config'

export default oxlint()
`,
    )
    writeFileSync(join(consumer, 'src/bad.js'), 'debugger\nexport const value = 1\n')
    writeFileSync(join(consumer, 'src/clean.js'), 'export const value = 1\n')
    writeFileSync(
      join(consumer, 'oxfmt.config.ts'),
      `import { oxfmt } from '@lumirelle/linter-config'

export default oxfmt()
`,
    )
    const formatted = spawnSync(process.execPath, [consumerBin('oxfmt'), '--check', 'src'], {
      cwd: consumer,
      encoding: 'utf8',
    })
    expect(formatted.status, formatted.stderr + formatted.stdout).toBe(0)

    const result = spawnSync(process.execPath, [consumerBin('oxlint'), '--format', 'json', 'src'], {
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
    expect(report.diagnostics.map((diagnostic) => [diagnostic.filename, diagnostic.code])).toEqual([
      ['src/bad.js', 'eslint(no-debugger)'],
    ])
  }, 30_000)

  it('publishes the resolved manifest through nub publish --dry-run', () => {
    const stdout = runNub(['publish', '--dry-run', '--no-git-checks', '--ignore-scripts', '--json'], PACKAGE_ROOT)
    const report = JSON.parse(stdout) as {
      name: string
      status: string
      files: { path: string }[]
    }
    expect(report.name).toBe('@lumirelle/linter-config')
    expect(report.status).toBe('dry-run')
    expect(report.files.map((file) => file.path)).toEqual(
      expect.arrayContaining(['LICENSE.md', 'README.md', 'dist/index.d.mts', 'dist/index.mjs', 'package.json']),
    )
  }, 30_000)
})
