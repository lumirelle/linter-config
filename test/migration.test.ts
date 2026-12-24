import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  lintNativeWorkspace,
  nativeBackendEnvironment,
  PACKAGE_ENTRY_URL,
  runNativeOxlint,
} from '../packages/config/test/helpers/native-oxlint'
import { isJsonObject, parseJsonChecked } from '../scripts/json'

const MIGRATION = readFileSync(
  join(import.meta.dirname, '..', 'docs', 'guide', 'migrating-from-linter-config.md'),
  'utf8',
)
const TSRS_ENV = nativeBackendEnvironment('tsrs')
const ROOT_IMPORT = "from '@lumirelle/code-style'"
const BUILT_IMPORT = `from ${JSON.stringify(PACKAGE_ENTRY_URL)}`

interface MigrationConfigSnippet {
  path: string
  source: string
}

/** Complete `oxlint.config.ts` snippets from the migration guide, in document order. */
function migrationConfigSnippets(markdown: string): MigrationConfigSnippet[] {
  const snippets: MigrationConfigSnippet[] = []
  for (const match of markdown.matchAll(/```ts\n(?<body>[\s\S]*?)\n```/gu)) {
    const body = match.groups!.body!
    const firstLine = body.split('\n')[0] ?? ''
    const pathMatch = /^\/\/ (?<path>[A-Za-z0-9_./-]*oxlint\.config\.(?:ts|mts))$/u.exec(firstLine)
    if (!pathMatch || !body.includes('export default') || !body.includes(ROOT_IMPORT)) {
      continue
    }
    snippets.push({ path: pathMatch.groups!.path!, source: body })
  }
  return snippets
}

const SNIPPETS = migrationConfigSnippets(MIGRATION)
const created: string[] = []

function scratchProject(): string {
  const prefix = join(tmpdir(), 'lumirelle-migration-')
  const directory = realpathSync(mkdtempSync(prefix))
  created.push(directory)
  return directory
}

const BASE_MANIFEST = {
  name: 'migration-consumer',
  private: true,
  type: 'module',
  devDependencies: {
    jest: '*',
    next: '*',
    react: '*',
    typescript: '*',
    vitest: '*',
    vue: '*',
  },
}

const TSCONFIG = JSON.stringify(
  {
    compilerOptions: {
      module: 'ESNext',
      moduleResolution: 'Bundler',
      noEmit: true,
      strict: true,
      target: 'ES2022',
    },
    include: ['src'],
  },
  null,
  2,
)

function writeManifest(directory: string, name: string): void {
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'package.json'), JSON.stringify({ ...BASE_MANIFEST, name }, null, 2))
}

function writeSource(directory: string, path: string, contents: string): void {
  const file = join(directory, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, contents)
}

function materializeSnippet(snippet: MigrationConfigSnippet): string {
  const root = scratchProject()
  const configDirectory = dirname(join(root, snippet.path))
  writeManifest(root, 'migration-root')
  if (configDirectory !== root) {
    writeManifest(configDirectory, 'migration-child')
  }
  writeFileSync(join(configDirectory, 'tsconfig.json'), TSCONFIG)
  writeSource(configDirectory, 'src/clean.ts', 'export const value: number = 1\n')
  const configPath = join(root, snippet.path)
  mkdirSync(dirname(configPath), { recursive: true })
  writeFileSync(configPath, snippet.source.replace(ROOT_IMPORT, BUILT_IMPORT))
  return configDirectory
}

interface PrintedConfig {
  options?: Record<string, boolean>
}

function isPrintedConfig(value: unknown): value is PrintedConfig {
  return isJsonObject(value)
}

function printSnippetConfig(snippet: MigrationConfigSnippet): PrintedConfig {
  const directory = materializeSnippet(snippet)
  const result = runNativeOxlint(directory, ['--print-config', 'src/clean.ts'], directory, TSRS_ENV)
  expect(result.status, `${snippet.path}\n${result.stderr}${result.stdout}`).toBe(0)
  return parseJsonChecked(result.stdout.slice(result.stdout.indexOf('{')), isPrintedConfig)
}

describe('the direct migration guide examples', () => {
  afterEach(() => {
    for (const directory of created.splice(0)) {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('ships complete Root-entry config snippets for the tested examples', () => {
    expect(SNIPPETS.length).toBeGreaterThanOrEqual(7)
    expect(SNIPPETS.some((snippet) => snippet.path === 'packages/web/oxlint.config.ts')).toBe(true)
    expect(SNIPPETS.some((snippet) => snippet.source.includes('typeAware: true'))).toBe(true)
    expect(SNIPPETS.some((snippet) => snippet.source.includes('.override('))).toBe(true)
  })

  const examples = SNIPPETS.map((snippet, index) => ({ ...snippet, index }))

  it.each(examples.filter(({ source }) => !source.includes('typeCheck: true')))(
    'loads snippet $index at $path in real Oxlint through the built package',
    (snippet) => {
      expect(printSnippetConfig(snippet)).toBeTypeOf('object')
    },
  )

  it.each(examples.filter(({ source }) => source.includes('typeCheck: true')))(
    'enables type checking for snippet $index at $path',
    (snippet) => {
      expect(printSnippetConfig(snippet).options).toStrictEqual({ typeAware: true, typeCheck: true })
    },
  )

  it('selects semantic rules from the root config and falls back on fresh child invocation', () => {
    const rootSnippet = SNIPPETS.filter(({ path }) => path === 'oxlint.config.ts')
      .filter(({ source }) => source.includes('typeAware: true'))
      .find(({ source }) => !source.includes('typeCheck: true'))
    const childSnippet = SNIPPETS.find((snippet) => snippet.path === 'packages/web/oxlint.config.ts')
    expect(rootSnippet).toBeDefined()
    expect(childSnippet).toBeDefined()

    const root = scratchProject()
    writeManifest(root, 'migration-workspace')
    writeFileSync(join(root, 'tsconfig.json'), TSCONFIG)
    writeSource(root, 'src/clean.ts', 'export const value: number = 1\n')
    writeFileSync(join(root, 'oxlint.config.ts'), rootSnippet!.source.replace(ROOT_IMPORT, BUILT_IMPORT))

    const child = join(root, 'packages', 'web')
    writeManifest(child, 'migration-web')
    writeFileSync(join(child, 'tsconfig.json'), TSCONFIG)
    writeFileSync(join(child, 'oxlint.config.ts'), childSnippet!.source.replace(ROOT_IMPORT, BUILT_IMPORT))
    writeSource(
      child,
      'src/bad.ts',
      `export function fail(): never {
  throw 'bad'
}
`,
    )

    const badFile = 'packages/web/src/bad.ts'
    const rulesFor = (diagnostics: { file: string; ruleId: string }[], file = badFile): string[] =>
      diagnostics.filter((diagnostic) => diagnostic.file === file).map((diagnostic) => diagnostic.ruleId)

    const workspace = lintNativeWorkspace(root, ['.'], root, TSRS_ENV)
    expect(workspace.status).toBe(1)
    expect(rulesFor(workspace.diagnostics)).toStrictEqual(['typescript/only-throw-error'])
    expect(rulesFor(workspace.diagnostics)).not.toContain('no-throw-literal')

    const childRun = lintNativeWorkspace(child, ['.'], child, TSRS_ENV)
    expect(childRun.status).toBe(1)
    expect(rulesFor(childRun.diagnostics, 'src/bad.ts')).toStrictEqual(['no-throw-literal'])
    expect(rulesFor(childRun.diagnostics, 'src/bad.ts')).not.toContain('typescript/only-throw-error')

    const explicit = lintNativeWorkspace(root, ['--config', join(root, 'oxlint.config.ts'), '.'], root, TSRS_ENV)
    expect(explicit.status).toBe(1)
    expect(rulesFor(explicit.diagnostics)).toStrictEqual(['typescript/only-throw-error'])
  })
})
