import type { NativeBackend } from './helpers/native-oxlint'
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { describe, expect, it } from 'vitest'
import {
  createNativeProject,
  lintNativeProject,
  nativeBackendEnvironment,
  runNativeOxlint,
  STAGED_FACTORY_URL,
} from './helpers/native-oxlint'
import { scratchDirectory } from './helpers/oxlint-binary'

const BACKENDS: readonly NativeBackend[] = ['tsrs', 'oxlint-tsgolint']

const TSCONFIG = JSON.stringify(
  {
    compilerOptions: {
      strict: true,
      target: 'ES2022',
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      noEmit: true,
      lib: ['ES2022', 'DOM'],
    },
    include: ['src'],
  },
  null,
  2,
)

const TYPESCRIPT_MANIFEST = {
  name: 'semantic-backend-consumer',
  private: true,
  type: 'module',
  devDependencies: { typescript: '*' },
}

function configSource(options: Record<string, unknown>): string {
  return `import oxlint from ${JSON.stringify(STAGED_FACTORY_URL)}

export default oxlint(${JSON.stringify(options)})
`
}

function ruleIdsFor(
  result: { diagnostics: Array<{ file: string; ruleId: string }> },
  file: string,
): string[] {
  return result.diagnostics.filter(diagnostic => diagnostic.file === file).map(d => d.ruleId)
}

function linesFor(
  result: { diagnostics: Array<{ file: string; ruleId: string; line: number }> },
  file: string,
  ruleId: string,
): number[] {
  return result.diagnostics
    .filter(diagnostic => diagnostic.file === file && diagnostic.ruleId === ruleId)
    .map(diagnostic => diagnostic.line)
}

const FLOATING_AND_ASSIGNMENT = `export function load(): Promise<number> {
  return Promise.resolve(1)
}

export function floating(): void {
  load()
}

export function assignment(): number {
  const value: number = 'bad'
  return value
}
`

describe.each(BACKENDS)('semantic backend integration with %s', backend => {
  const env = nativeBackendEnvironment(backend)

  it('distinguishes floating promises from compiler assignment diagnostics', () => {
    const fixture = createNativeProject(
      'lumirelle-backend-floating-',
      configSource({ typescript: true, node: false, typeAware: true }),
      {
        'src/sample.ts': FLOATING_AND_ASSIGNMENT,
        'tsconfig.json': TSCONFIG,
      },
      TYPESCRIPT_MANIFEST,
    )
    try {
      const result = lintNativeProject(fixture.directory, ['src'], env)
      expect(result.status).toBe(1)
      expect(linesFor(result, 'src/sample.ts', 'typescript/no-floating-promises')).toEqual([6])
      expect(
        result.diagnostics.filter(
          diagnostic =>
            diagnostic.file === 'src/sample.ts' && /^typescript\/TS\d+$/u.test(diagnostic.ruleId),
        ),
      ).toEqual([])
    } finally {
      fixture.remove()
    }

    const checked = createNativeProject(
      'lumirelle-backend-typecheck-',
      configSource({ typescript: true, node: false, typeAware: true, typeCheck: true }),
      {
        'src/sample.ts': FLOATING_AND_ASSIGNMENT,
        'tsconfig.json': TSCONFIG,
      },
      TYPESCRIPT_MANIFEST,
    )
    try {
      const result = lintNativeProject(checked.directory, ['src'], env)
      expect(result.status).toBe(1)
      expect(linesFor(result, 'src/sample.ts', 'typescript/no-floating-promises')).toEqual([6])
      expect(linesFor(result, 'src/sample.ts', 'typescript/TS2322')).toEqual([10])
    } finally {
      checked.remove()
    }
  })

  it('resolves referenced TypeScript projects and reports semantic diagnostics in each', () => {
    const fixture = createNativeProject(
      'lumirelle-backend-projects-',
      configSource({ typescript: true, node: false, typeAware: true }),
      {
        'tsconfig.json': JSON.stringify(
          {
            files: [],
            references: [{ path: './packages/models' }, { path: './packages/app' }],
          },
          null,
          2,
        ),
        'packages/models/package.json': JSON.stringify({
          name: 'models',
          type: 'module',
          exports: {
            '.': { types: './dist/index.d.ts', default: './dist/index.js' },
          },
        }),
        'packages/models/tsconfig.json': JSON.stringify(
          {
            compilerOptions: {
              composite: true,
              declaration: true,
              outDir: 'dist',
              rootDir: 'src',
              strict: true,
              target: 'ES2022',
              module: 'NodeNext',
              moduleResolution: 'NodeNext',
            },
            include: ['src'],
          },
          null,
          2,
        ),
        'packages/models/src/index.ts':
          "export function load(): Promise<number> {\n  return Promise.resolve(1)\n}\nexport function fail(): never {\n  throw 'bad'\n}\n",
        'packages/models/dist/index.d.ts':
          'export declare function load(): Promise<number>;\nexport declare function fail(): never;\n',
        'packages/app/package.json': JSON.stringify({
          name: 'app',
          type: 'module',
          dependencies: { models: '*' },
        }),
        'packages/app/tsconfig.json': JSON.stringify(
          {
            compilerOptions: {
              composite: true,
              declaration: true,
              outDir: 'dist',
              rootDir: 'src',
              strict: true,
              target: 'ES2022',
              module: 'NodeNext',
              moduleResolution: 'NodeNext',
            },
            include: ['src'],
            references: [{ path: '../models' }],
          },
          null,
          2,
        ),
        'packages/app/src/main.ts':
          "import { load } from 'models'\n\nexport function main(): void {\n  load()\n  debugger\n}\n",
        'packages/app/src/clean.ts':
          "import { load } from 'models'\n\nexport async function clean(): Promise<void> {\n  await load()\n}\n",
      },
      TYPESCRIPT_MANIFEST,
    )
    try {
      const modulesDirectory = join(fixture.directory, 'node_modules')
      mkdirSync(modulesDirectory, { recursive: true })
      // A package import resolved through the declaration output and project references.
      createPackageLink(
        join(modulesDirectory, 'models'),
        join(fixture.directory, 'packages/models'),
      )

      const result = lintNativeProject(
        fixture.directory,
        ['packages/models/src', 'packages/app/src'],
        env,
      )
      expect(result.status).toBe(1)
      expect(result.files).toBe(3)
      expect(ruleIdsFor(result, 'packages/models/src/index.ts')).toContain(
        'typescript/only-throw-error',
      )
      expect(ruleIdsFor(result, 'packages/app/src/main.ts')).toContain(
        'typescript/no-floating-promises',
      )
      expect(ruleIdsFor(result, 'packages/app/src/clean.ts')).not.toContain(
        'typescript/no-floating-promises',
      )
    } finally {
      fixture.remove()
    }
  })

  it('requires built declaration output before semantic types resolve and compiler checks pass', () => {
    const fixture = createNativeProject(
      'lumirelle-backend-declarations-',
      configSource({ typescript: true, node: false, typeAware: true, typeCheck: true }),
      {
        'src/main.ts':
          "import { load } from 'models'\n\nexport function main(): void {\n  load()\n}\n",
        'models/package.json': JSON.stringify({
          name: 'models',
          type: 'module',
          exports: {
            '.': { types: './dist/index.d.ts', default: './dist/index.js' },
          },
        }),
        'models/src/index.ts':
          'export function load(): Promise<number> {\n  return Promise.resolve(1)\n}\n',
        'tsconfig.json': TSCONFIG,
      },
      TYPESCRIPT_MANIFEST,
    )
    try {
      const modelsLink = join(fixture.directory, 'node_modules/models')
      mkdirSync(join(fixture.directory, 'node_modules'), { recursive: true })
      createPackageLink(modelsLink, join(fixture.directory, 'models'))

      const missing = lintNativeProject(fixture.directory, ['src'], env)
      expect(missing.status).toBe(1)
      expect(ruleIdsFor(missing, 'src/main.ts')).toContain('typescript/TS2307')
      expect(ruleIdsFor(missing, 'src/main.ts')).not.toContain('typescript/no-floating-promises')

      mkdirSync(join(fixture.directory, 'models/dist'), { recursive: true })
      writeFileSync(
        join(fixture.directory, 'models/dist/index.d.ts'),
        'export declare function load(): Promise<number>;\n',
      )

      const built = lintNativeProject(fixture.directory, ['src'], env)
      expect(built.status).toBe(1)
      expect(ruleIdsFor(built, 'src/main.ts')).not.toContain('typescript/TS2307')
      expect(ruleIdsFor(built, 'src/main.ts')).toContain('typescript/no-floating-promises')
    } finally {
      fixture.remove()
    }
  })

  it('handles files unmatched by the tsconfig include without dropping syntax checks', () => {
    const fixture = createNativeProject(
      'lumirelle-backend-unmatched-',
      configSource({ typescript: true, node: false, typeAware: true }),
      {
        'src/inside.ts': 'export function inside(): void {\n  Promise.resolve(1)\n  debugger\n}\n',
        'other/outside.ts':
          'export function outside(): void {\n  Promise.resolve(1)\n  debugger\n}\n',
        'tsconfig.json': TSCONFIG,
      },
      TYPESCRIPT_MANIFEST,
    )
    try {
      const result = lintNativeProject(fixture.directory, ['src', 'other'], env)
      expect(result.status).toBe(1)
      expect(result.files).toBe(2)
      expect(ruleIdsFor(result, 'src/inside.ts')).toContain('typescript/no-floating-promises')
      expect(ruleIdsFor(result, 'other/outside.ts')).toContain('no-debugger')
    } finally {
      fixture.remove()
    }
  })
})

function createPackageLink(link: string, target: string): void {
  symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir')
}

describe('type-check and missing-backend behavior', () => {
  it('rejects type-check alone in config and CLI while keeping conditional defaults', () => {
    const cases = [
      { options: { typescript: true, typeCheck: true }, args: [] },
      { options: { typescript: true, typeAware: false, typeCheck: true }, args: [] },
      { options: { typescript: true, typeAware: false }, args: ['--type-check'] },
    ] as const
    for (const scenario of cases) {
      const fixture = createNativeProject(
        'lumirelle-backend-type-check-alone-',
        configSource(scenario.options),
        {
          'src/throw.ts': "export function fail(): never {\n  throw 'bad'\n}\n",
          'tsconfig.json': TSCONFIG,
        },
        TYPESCRIPT_MANIFEST,
      )
      try {
        const result = runNativeOxlint(
          fixture.directory,
          [
            '--format',
            'json',
            ...scenario.args,
            '--config',
            join(fixture.directory, 'oxlint.config.mjs'),
            'src',
          ],
          fixture.directory,
        )
        expect(result.status).toBe(1)
        const output = `${result.stdout}${result.stderr}`
        expect(output).toContain('The `--type-check` option requires type-aware linting.')
        expect(output).toContain(
          'Use `--type-aware --type-check` or enable `options.typeAware` in your config.',
        )
      } finally {
        fixture.remove()
      }
    }
  })

  it('fails clearly when the backend is missing and still supports nonsemantic runs', () => {
    const fixture = createNativeProject(
      'lumirelle-backend-missing-',
      configSource({ typescript: true, node: false, typeAware: true }),
      {
        'src/throw.ts': "export function fail(): never {\n  throw 'bad'\n}\n",
        'tsconfig.json': TSCONFIG,
      },
      TYPESCRIPT_MANIFEST,
    )
    const empty = scratchDirectory('lumirelle-missing-backend-')
    try {
      const result = runNativeOxlint(
        fixture.directory,
        ['--format', 'json', '--config', join(fixture.directory, 'oxlint.config.mjs'), 'src'],
        fixture.directory,
        { OXLINT_TSGOLINT_PATH: empty.directory },
      )
      expect(result.status).toBe(1)
      const output = `${result.stdout}${result.stderr}`
      expect(output).toContain('Failed to find type-aware linter executable')
      expect(output).toContain("'tsrs-lint'")
      expect(output).toContain("'tsgolint'")

      const nonsemantic = createNativeProject(
        'lumirelle-backend-missing-off-',
        configSource({ typescript: true, node: false, typeAware: false }),
        {
          'src/throw.ts': "export function fail(): never {\n  throw 'bad'\n}\n",
          'tsconfig.json': TSCONFIG,
        },
        TYPESCRIPT_MANIFEST,
      )
      try {
        const fallback = lintNativeProject(nonsemantic.directory, ['src'], {
          OXLINT_TSGOLINT_PATH: empty.directory,
        })
        expect(fallback.status).toBe(1)
        expect(ruleIdsFor(fallback, 'src/throw.ts')).toEqual(['no-throw-literal'])
      } finally {
        nonsemantic.remove()
      }
    } finally {
      empty.remove()
      fixture.remove()
    }
  })
})
