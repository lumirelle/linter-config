import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lintStackExample } from '../../playground/stack-harness'
import { loadStackConfig, resolveStackExample } from '../../playground/stacks'
import {
  lintNativeWorkspace,
  nativeBackendEnvironment,
} from '../../packages/config/test/helpers/native-oxlint'

const FIXTURES = join(import.meta.dirname, '..', 'fixtures', 'stacks')
const TSRS_ENV = nativeBackendEnvironment('tsrs')

function lintFixture(name: string, patterns: string[] = ['.']) {
  const directory = join(FIXTURES, name)
  return lintNativeWorkspace(directory, patterns, directory, TSRS_ENV)
}

function diagnosticsFor(
  result: { diagnostics: { file: string; ruleId: string }[] },
  file: string,
): string[] {
  return result.diagnostics
    .filter(diagnostic => diagnostic.file === file)
    .map(diagnostic => diagnostic.ruleId)
}

describe('the vanilla JavaScript Stack example', () => {
  it('demonstrates ESM and CommonJS module kinds with explicit extensions and manifests', async () => {
    const example = await resolveStackExample('javascript')
    const manifest = JSON.parse(readFileSync(join(example.directory, 'package.json'), 'utf8')) as {
      type?: string
    }

    expect(manifest.type).toBe('module')
    for (const file of ['src/index.js', 'src/format.js', 'src/legacy.cjs', 'src/constants.mjs']) {
      expect(existsSync(join(example.directory, file)), file).toBe(true)
    }
    const nestedManifest = JSON.parse(
      readFileSync(join(example.directory, 'commonjs', 'package.json'), 'utf8'),
    ) as { type?: string }
    expect(nestedManifest.type).toBe('commonjs')
    expect(existsSync(join(example.directory, 'commonjs', 'oxlint.config.mts'))).toBe(true)
    expect(existsSync(join(example.directory, 'commonjs', 'src', 'index.js'))).toBe(true)
  })

  it('lints clean with real Oxlint and built package exports', async () => {
    const example = await resolveStackExample('javascript')
    const result = lintStackExample(example)

    expect(result.status).toBe(0)
    expect(result.files).toBeGreaterThan(0)
    expect(result.diagnostics).toEqual([])
  })

  it('reports ESM and CommonJS diagnostics from the separate diagnostic fixture', () => {
    const result = lintFixture('javascript-module')

    expect(result.status).toBe(1)
    expect(diagnosticsFor(result, 'src/module-exports.js')).toContain('unicorn/prefer-module')
    expect(diagnosticsFor(result, 'src/exports-assign.cjs')).toEqual(
      expect.arrayContaining(['node/exports-style', 'node/no-exports-assign']),
    )
    expect(diagnosticsFor(result, 'src/clean.cjs')).toEqual([])
    expect(diagnosticsFor(result, 'commonjs/src/exports-assign.js')).toEqual(
      expect.arrayContaining(['node/exports-style', 'node/no-exports-assign']),
    )
    expect(diagnosticsFor(result, 'commonjs/src/exports-assign.js')).not.toContain(
      'unicorn/prefer-module',
    )
    expect(diagnosticsFor(result, 'commonjs/src/clean.js')).toEqual([])
  })
})

describe('the TypeScript Stack example', () => {
  it('ships declarations, a tsconfig and semantic configuration with a backend', async () => {
    const example = await resolveStackExample('typescript')
    const manifest = JSON.parse(readFileSync(join(example.directory, 'package.json'), 'utf8')) as {
      devDependencies?: Record<string, string>
    }
    const config = readFileSync(join(example.directory, 'oxlint.config.ts'), 'utf8')
    const tsconfig = JSON.parse(readFileSync(join(example.directory, 'tsconfig.json'), 'utf8')) as {
      files?: string[]
      references?: { path: string }[]
    }
    const lib = JSON.parse(readFileSync(join(example.directory, 'tsconfig.lib.json'), 'utf8')) as {
      extends?: string
      include?: string[]
      exclude?: string[]
    }
    const test = JSON.parse(
      readFileSync(join(example.directory, 'tsconfig.test.json'), 'utf8'),
    ) as {
      include?: string[]
    }

    expect(manifest.devDependencies?.typescript).toBeDefined()
    expect(manifest.devDependencies?.tsrs).toBeDefined()
    expect(config).toMatch(/typeAware:\s*true/u)
    expect(tsconfig.files).toEqual([])
    expect(tsconfig.references?.map(reference => reference.path)).toEqual(
      expect.arrayContaining([
        './tsconfig.lib.json',
        './tsconfig.test.json',
        './tsconfig.node.json',
      ]),
    )
    expect(lib.extends).toBe('@lumirelle/tsconfig/ts')
    expect(lib.include).toContain('src/**/*')
    expect(lib.exclude).toContain('src/**/*.test.*')
    expect(test.include).toContain('src/**/*.test.*')
    for (const file of ['src/index.ts', 'src/greet.ts', 'src/types.d.ts']) {
      expect(existsSync(join(example.directory, file)), file).toBe(true)
    }
  })

  it('lints clean with real Oxlint, semantic selection and built package exports', async () => {
    const example = await resolveStackExample('typescript')
    const result = lintStackExample(example)

    expect(result.status).toBe(0)
    expect(result.files).toBeGreaterThan(0)
    expect(result.diagnostics).toEqual([])
  })

  it('reports declaration and semantic diagnostics from the separate fixture', () => {
    const result = lintFixture('typescript-semantic')

    expect(result.status).toBe(1)
    expect(diagnosticsFor(result, 'src/types.d.ts')).toContain('typescript/no-explicit-any')
    expect(diagnosticsFor(result, 'src/semantic.ts')).toEqual(
      expect.arrayContaining(['typescript/no-floating-promises', 'typescript/only-throw-error']),
    )
    expect(diagnosticsFor(result, 'src/semantic.ts')).not.toContain('no-throw-literal')
    expect(diagnosticsFor(result, 'src/clean.ts')).toEqual([])
  })
})

describe('the Node.js Stack example', () => {
  it('ships Node scripts and a detected Jest suite', async () => {
    const example = await resolveStackExample('node')
    const manifest = JSON.parse(readFileSync(join(example.directory, 'package.json'), 'utf8')) as {
      devDependencies?: Record<string, string>
    }

    expect(manifest.devDependencies?.jest).toBeDefined()
    expect(manifest.devDependencies?.vitest).toBeUndefined()
    expect(readFileSync(join(example.directory, 'mise.toml'), 'utf8')).toContain('[tasks.test]')
    for (const file of ['src/cli.js', 'src/format.js', 'src/format.test.js']) {
      expect(existsSync(join(example.directory, file)), file).toBe(true)
    }
    const config = JSON.stringify(await loadStackConfig(example))
    expect(config).toContain('jest/no-disabled-tests')
    expect(config).not.toContain('vitest/no-disabled-tests')
  })

  it('lints clean with real Oxlint and built package exports', async () => {
    const example = await resolveStackExample('node')
    const result = lintStackExample(example)

    expect(result.status).toBe(0)
    expect(result.files).toBeGreaterThan(0)
    expect(result.diagnostics).toEqual([])
  })

  it('reports Node and Jest diagnostics from the separate fixture', () => {
    const result = lintFixture('node-jest')

    expect(result.status).toBe(1)
    expect(diagnosticsFor(result, 'src/format.test.js')).toContain('jest/no-disabled-tests')
    expect(diagnosticsFor(result, 'src/format.test.js')).not.toContain('vitest/no-disabled-tests')
    expect(diagnosticsFor(result, 'src/path.js')).toContain('node/no-path-concat')
    expect(diagnosticsFor(result, 'src/clean.js')).toEqual([])
  })
})

describe('the monorepo Stack example', () => {
  it('ships a private workspace with nested package configs and independent manifests', async () => {
    const example = await resolveStackExample('monorepo')
    const manifest = JSON.parse(readFileSync(join(example.directory, 'package.json'), 'utf8')) as {
      private?: boolean
      workspaces?: string[]
      devDependencies?: Record<string, string>
    }
    const rootConfig = readFileSync(join(example.directory, 'oxlint.config.ts'), 'utf8')

    expect(manifest.private).toBe(true)
    expect(manifest.workspaces).toEqual(['packages/*'])
    expect(manifest.devDependencies?.jest).toBeDefined()
    expect(manifest.devDependencies?.vitest).toBeDefined()
    expect(rootConfig).toMatch(/typeAware:\s*true/u)
    expect(rootConfig).toMatch(/tests\/jest/u)
    expect(rootConfig).toMatch(/tests\/vitest/u)

    for (const file of [
      'tsconfig.json',
      'tsconfig.node.json',
      'README.md',
      'tests/jest/basic.test.js',
      'tests/vitest/basic.test.js',
      'packages/core/package.json',
      'packages/core/oxlint.config.ts',
      'packages/core/tsconfig.lib.json',
      'packages/core/tsconfig.test.json',
      'packages/core/tsconfig.node.json',
      'packages/core/src/index.ts',
      'packages/core/src/greeting.test.ts',
      'packages/cli/package.json',
      'packages/cli/oxlint.config.ts',
      'packages/cli/tsconfig.lib.json',
      'packages/cli/tsconfig.test.json',
      'packages/cli/tsconfig.node.json',
      'packages/cli/src/index.ts',
      'packages/cli/src/index.test.js',
    ]) {
      expect(existsSync(join(example.directory, file)), file).toBe(true)
    }

    const core = JSON.parse(
      readFileSync(join(example.directory, 'packages/core/package.json'), 'utf8'),
    ) as { devDependencies?: Record<string, string> }
    const cli = JSON.parse(
      readFileSync(join(example.directory, 'packages/cli/package.json'), 'utf8'),
    ) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    expect(core.devDependencies?.typescript).toBeDefined()
    expect(core.devDependencies?.vitest).toBeDefined()
    expect(core.devDependencies?.jest).toBeUndefined()
    expect(cli.devDependencies?.typescript).toBeDefined()
    expect(cli.devDependencies?.jest).toBeDefined()
    expect(cli.devDependencies?.vitest).toBeUndefined()
    expect(cli.dependencies?.['@lumirelle/example-monorepo-core']).toBeDefined()
    for (const config of ['packages/core/oxlint.config.ts', 'packages/cli/oxlint.config.ts']) {
      expect(readFileSync(join(example.directory, config), 'utf8')).not.toMatch(/typeAware/u)
    }

    const rootTsconfig = JSON.parse(
      readFileSync(join(example.directory, 'tsconfig.json'), 'utf8'),
    ) as {
      files?: string[]
      references?: { path: string }[]
    }
    expect(rootTsconfig.files).toEqual([])
    expect(rootTsconfig.references?.map(reference => reference.path)).toEqual(
      expect.arrayContaining([
        './packages/core/tsconfig.lib.json',
        './packages/core/tsconfig.test.json',
        './packages/core/tsconfig.node.json',
        './packages/cli/tsconfig.lib.json',
        './packages/cli/tsconfig.test.json',
        './packages/cli/tsconfig.node.json',
        './tsconfig.node.json',
      ]),
    )
    for (const packageName of ['core', 'cli']) {
      const lib = JSON.parse(
        readFileSync(join(example.directory, `packages/${packageName}/tsconfig.lib.json`), 'utf8'),
      ) as { extends?: string; include?: string[]; exclude?: string[] }
      expect(lib.extends).toBe('@lumirelle/tsconfig/ts')
      expect(lib.include).toContain('src/**/*')
      expect(lib.exclude).toContain('src/**/*.test.*')
    }
  })

  it('documents and ships built workspace declarations before semantic linting', async () => {
    const example = await resolveStackExample('monorepo')
    const readme = readFileSync(join(example.directory, 'README.md'), 'utf8')

    expect(readme).toContain('mise run //playground/monorepo:build')
    expect(readme).toMatch(/packages\/core|packages\/cli|child/iu)
    expect(existsSync(join(example.directory, 'packages/core/dist/index.d.mts'))).toBe(true)
    expect(existsSync(join(example.directory, 'packages/cli/dist/index.d.mts'))).toBe(true)
  })

  it('lints clean from the workspace root and from each child package directory', async () => {
    const example = await resolveStackExample('monorepo')
    const rootResult = lintStackExample(example)
    const coreResult = lintNativeWorkspace(
      join(example.directory, 'packages/core'),
      ['.'],
      join(example.directory, 'packages/core'),
      TSRS_ENV,
    )
    const cliResult = lintNativeWorkspace(
      join(example.directory, 'packages/cli'),
      ['.'],
      join(example.directory, 'packages/cli'),
      TSRS_ENV,
    )

    expect(rootResult.status).toBe(0)
    expect(rootResult.files).toBeGreaterThan(5)
    expect(rootResult.diagnostics).toEqual([])
    expect(coreResult.status).toBe(0)
    expect(coreResult.files).toBeGreaterThan(0)
    expect(coreResult.diagnostics).toEqual([])
    expect(cliResult.status).toBe(0)
    expect(cliResult.files).toBeGreaterThan(0)
    expect(cliResult.diagnostics).toEqual([])
  })

  it('reports split runner and independent package detection diagnostics from the fixture', () => {
    const result = lintFixture('monorepo-split')

    expect(result.status).toBe(1)
    expect(diagnosticsFor(result, 'tests/jest/basic.test.js')).toContain('jest/no-disabled-tests')
    expect(diagnosticsFor(result, 'tests/jest/basic.test.js')).not.toContain(
      'vitest/no-disabled-tests',
    )
    expect(diagnosticsFor(result, 'tests/vitest/basic.test.js')).toContain(
      'vitest/no-disabled-tests',
    )
    expect(diagnosticsFor(result, 'tests/vitest/basic.test.js')).not.toContain(
      'jest/no-disabled-tests',
    )
    expect(diagnosticsFor(result, 'packages/core/src/core.test.ts')).toContain(
      'vitest/no-disabled-tests',
    )
    expect(diagnosticsFor(result, 'packages/core/src/core.test.ts')).not.toContain(
      'jest/no-disabled-tests',
    )
    expect(diagnosticsFor(result, 'packages/core/src/types.ts')).toContain(
      'typescript/no-explicit-any',
    )
    expect(diagnosticsFor(result, 'packages/cli/src/cli.test.js')).toContain(
      'jest/no-disabled-tests',
    )
    expect(diagnosticsFor(result, 'packages/cli/src/cli.test.js')).not.toContain(
      'vitest/no-disabled-tests',
    )
  })
})
