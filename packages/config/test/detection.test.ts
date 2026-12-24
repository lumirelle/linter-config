import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import type { OxlintConfig } from 'oxlint'
import { describe, expect, it } from 'vitest'
import { isJsonObject } from '../../../scripts/json'
import type { BlockName, Rules } from '../src'
import { parseOxlintConfigJson } from './helpers/effective-config'
import { lintNativeWorkspace, PACKAGE_ENTRY_URL, writeWorkspaceFile as writeFixtureFile } from './helpers/native-oxlint'
import { scratchDirectory } from './helpers/oxlint-binary'

const BLOCK_ORDER: BlockName[] = ['javascript', 'typescript', 'jsx', 'react', 'nextjs', 'vue', 'node', 'jest', 'vitest']

/** One valid rule per named block, injected as scoped overrides to observe activation. */
const BLOCK_PROBES: Record<BlockName, string> = {
  javascript: 'no-alert',
  typescript: 'typescript/no-explicit-any',
  jsx: 'jsx-a11y/alt-text',
  react: 'react/rules-of-hooks',
  nextjs: 'nextjs/no-assign-module-variable',
  vue: 'vue/no-arrow-functions-in-watch',
  node: 'node/no-path-concat',
  jest: 'jest/no-disabled-tests',
  vitest: 'vitest/no-disabled-tests',
}

const PROBE_OVERRIDES = Object.fromEntries(
  BLOCK_ORDER.map((block) => [block, { [BLOCK_PROBES[block]]: 'error' }]),
) as Partial<Record<BlockName, Rules>>

function manifest(fields: Record<string, unknown> = {}): Record<string, unknown> {
  return { name: 'fixture', private: true, type: 'module', ...fields }
}

interface ResolveFixture {
  manifest?: Record<string, unknown>
  configPath?: string
  files?: Record<string, string>
}

function isOverrideMap(value: unknown): value is Partial<Record<BlockName, Rules>> {
  return isJsonObject(value)
}

/** Resolves the factory from a scratch configuration file and returns its Oxlint config. */
function resolveConfig(options: Record<string, unknown> = {}, fixture: ResolveFixture = {}) {
  const { directory, remove } = scratchDirectory('lumirelle-native-detection-')
  const configPath = fixture.configPath ?? 'oxlint.config.mjs'
  try {
    if (fixture.manifest !== undefined) {
      writeFixtureFile(directory, 'package.json', JSON.stringify(fixture.manifest, null, 2))
    }
    for (const [file, contents] of Object.entries(fixture.files ?? {})) {
      writeFixtureFile(directory, file, contents)
    }
    const optionOverrides = isOverrideMap(options.overrides) ? options.overrides : {}
    const mergedOptions = {
      ...options,
      overrides: {
        ...PROBE_OVERRIDES,
        ...optionOverrides,
      },
    }
    const source = `import { oxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint(${JSON.stringify(mergedOptions)})
`
    const path = writeFixtureFile(directory, configPath, source)
    const resolveScript = `const module = await import(${JSON.stringify(pathToFileURL(path).href)})
const config = await module.default
process.stdout.write(JSON.stringify(config))
`
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval', resolveScript], {
      cwd: process.cwd(),
      encoding: 'utf8',
    })
    if (result.status !== 0) {
      throw new Error(`Resolving the fixture configuration failed: ${result.stderr}`)
    }
    return parseOxlintConfigJson(result.stdout)
  } finally {
    remove()
  }
}

/** Named blocks that carried their probe override, in canonical order. */
function activeBlocks(config: OxlintConfig): BlockName[] {
  const rules = new Set(Object.keys(config.rules ?? {}))
  for (const override of config.overrides ?? []) {
    for (const rule of Object.keys(override.rules ?? {})) {
      rules.add(rule)
    }
  }
  return BLOCK_ORDER.filter((block) => rules.has(BLOCK_PROBES[block]))
}

function summaries(result: { diagnostics: { file: string; ruleId: string; severity: string; line: number }[] }): {
  file: string
  ruleId: string
  severity: string
  line: number
}[] {
  return result.diagnostics.map(({ file, ruleId, severity, line }) => ({
    file,
    ruleId,
    severity,
    line,
  }))
}

describe('project-relative target detection', () => {
  it('uses the nearest manifest and walks up to it', () => {
    const outerManifest = manifest({
      dependencies: {
        typescript: '*',
        react: '*',
        '@typescript/native-preview': '*',
        next: '*',
        vue: '*',
        jest: '*',
        vitest: '*',
      },
      devDependencies: { 'react-dom': '*' },
    })
    const nearest = resolveConfig(
      {},
      {
        manifest: outerManifest,
        configPath: 'packages/app/oxlint.config.mjs',
        files: {
          'packages/app/package.json': JSON.stringify(
            manifest({
              dependencies: { vue: '*' },
              devDependencies: { jest: '*', vitest: '*' },
            }),
          ),
        },
      },
    )
    expect(activeBlocks(nearest)).toStrictEqual(['javascript', 'jsx', 'vue', 'node', 'jest', 'vitest'])

    const walkedUp = resolveConfig(
      {},
      {
        manifest: manifest({ devDependencies: { typescript: '*' } }),
        configPath: 'packages/app/oxlint.config.mjs',
      },
    )
    expect(activeBlocks(walkedUp)).toStrictEqual(['javascript', 'typescript', 'node'])

    const sibling = resolveConfig(
      {},
      {
        manifest: manifest(),
        files: {
          'packages/sibling/package.json': JSON.stringify(manifest({ devDependencies: { typescript: '*' } })),
        },
      },
    )
    expect(activeBlocks(sibling)).toStrictEqual(['javascript', 'node'])
  })

  it('falls back silently to empty defaults without a manifest', () => {
    const config = resolveConfig()
    expect(activeBlocks(config)).toStrictEqual(['javascript', 'node'])
    expect(config.options).toBeUndefined()
  })

  it('counts only direct dependencies and devDependencies', () => {
    const optionalOnly = resolveConfig(
      {},
      {
        manifest: manifest({
          optionalDependencies: { typescript: '*', react: '*' },
          peerDependencies: { vue: '*', vitest: '*' },
        }),
      },
    )
    expect(activeBlocks(optionalOnly)).toStrictEqual(['javascript', 'node'])

    for (const field of ['dependencies', 'devDependencies'] as const) {
      const config = resolveConfig({}, { manifest: manifest({ [field]: { typescript: '*' } }) })
      expect(activeBlocks(config)).toStrictEqual(['javascript', 'typescript', 'node'])
    }
  })

  it.each([
    ['typescript', 'devDependencies', ['javascript', 'typescript', 'node']],
    ['@typescript/native-preview', 'dependencies', ['javascript', 'typescript', 'node']],
    ['react', 'dependencies', ['javascript', 'jsx', 'react', 'node']],
    ['react-dom', 'devDependencies', ['javascript', 'jsx', 'react', 'node']],
    ['next', 'dependencies', ['javascript', 'nextjs', 'node']],
    ['vue', 'dependencies', ['javascript', 'jsx', 'vue', 'node']],
    ['jest', 'devDependencies', ['javascript', 'node', 'jest']],
    ['vitest', 'dependencies', ['javascript', 'node', 'vitest']],
  ] as const)('detects %s from %s', (signal, field, expected) => {
    const config = resolveConfig({}, { manifest: manifest({ [field]: { [signal]: '*' } }) })
    expect(activeBlocks(config)).toStrictEqual(expected)
  })

  it('lets explicit booleans beat detection and enables targets from option objects', () => {
    const allSignals = manifest({
      dependencies: {
        typescript: '*',
        react: '*',
        'react-dom': '*',
        next: '*',
        vue: '*',
        jest: '*',
        vitest: '*',
      },
    })
    const disabled = resolveConfig(
      {
        typescript: false,
        react: false,
        nextjs: false,
        vue: false,
        node: false,
        jest: false,
        vitest: false,
        jsx: false,
      },
      { manifest: allSignals },
    )
    expect(activeBlocks(disabled)).toStrictEqual(['javascript'])

    const forced = resolveConfig(
      {
        typescript: true,
        react: true,
        nextjs: true,
        vue: true,
        node: true,
        jest: true,
        vitest: true,
        jsx: true,
      },
      {},
    )
    expect(activeBlocks(forced)).toStrictEqual(BLOCK_ORDER)

    const objects = resolveConfig(
      {
        typescript: {},
        react: {},
        nextjs: {},
        vue: {},
        node: {},
        jest: {},
        vitest: {},
      },
      {},
    )
    expect(activeBlocks(objects)).toStrictEqual(BLOCK_ORDER)

    const forcedJsx = resolveConfig({ jsx: {} }, {})
    expect(activeBlocks(forcedJsx)).toStrictEqual(['javascript', 'jsx', 'node'])

    const forcedA11yObject = resolveConfig({ jsx: { a11y: {} } }, {})
    expect(activeBlocks(forcedA11yObject)).toStrictEqual(['javascript', 'jsx', 'node'])
  })

  it('keeps JavaScript active even when given false at runtime', () => {
    const config = resolveConfig({ javascript: false, node: false })
    expect(activeBlocks(config)).toStrictEqual(['javascript'])
  })

  it('controls accessibility independently of framework detection', () => {
    const reactManifest = manifest({ dependencies: { react: '*' } })

    const disabledJsx = resolveConfig({ jsx: false }, { manifest: reactManifest })
    expect(activeBlocks(disabledJsx)).toStrictEqual(['javascript', 'react', 'node'])

    const disabledA11y = resolveConfig({ jsx: { a11y: false } }, { manifest: reactManifest })
    expect(activeBlocks(disabledA11y)).toStrictEqual(['javascript', 'react', 'node'])

    const forcedBoolean = resolveConfig({ jsx: true }, {})
    expect(activeBlocks(forcedBoolean)).toStrictEqual(['javascript', 'jsx', 'node'])

    const forcedA11y = resolveConfig({ jsx: { a11y: true } }, {})
    expect(activeBlocks(forcedA11y)).toStrictEqual(['javascript', 'jsx', 'node'])

    const forcedA11yObject = resolveConfig({ jsx: { a11y: { files: ['src/**/*.tsx'] } } }, {})
    expect(activeBlocks(forcedA11yObject)).toStrictEqual(['javascript', 'jsx', 'node'])

    const disabledReact = resolveConfig({ react: false }, { manifest: reactManifest })
    expect(activeBlocks(disabledReact)).toStrictEqual(['javascript', 'node'])
  })

  it.each(['tsrs', 'oxlint-tsgolint'] as const)(
    'lets neither %s nor tsconfig activate TypeScript or semantic options',
    (backend) => {
      const config = resolveConfig(
        {},
        {
          manifest: manifest({ devDependencies: { [backend]: '*' } }),
          files: {
            'tsconfig.json': JSON.stringify({ compilerOptions: { strict: true } }),
          },
        },
      )
      expect(activeBlocks(config)).toStrictEqual(['javascript', 'node'])
      expect(config.options).toBeUndefined()
    },
  )

  it('does not infer semantic activation from a backend next to TypeScript', () => {
    const config = resolveConfig({}, { manifest: manifest({ devDependencies: { typescript: '*', tsrs: '*' } }) })
    expect(activeBlocks(config)).toStrictEqual(['javascript', 'typescript', 'node'])
    expect(config.options).toBeUndefined()
  })
})

describe('configuration-relative activation in a real Oxlint 1.98 workspace', () => {
  const rootConfigSource = (options: string): string =>
    `import { oxlint } from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint(${options})
`

  it('observes independent root and child activation from the workspace, child and external cwd', () => {
    const workspace = scratchDirectory('lumirelle-native-workspace-')
    const external = scratchDirectory('lumirelle-native-external-')
    try {
      writeFixtureFile(
        workspace.directory,
        'package.json',
        JSON.stringify(manifest({ devDependencies: { react: '^19.0.0', typescript: '^5.0.0' } })),
      )
      const rootConfig = writeFixtureFile(
        workspace.directory,
        'oxlint.config.ts',
        rootConfigSource(`{
  overrides: {
    react: { 'react/jsx-no-duplicate-props': 'error' },
    typescript: { 'typescript/no-explicit-any': 'error' },
  },
}`),
      )
      writeFixtureFile(
        workspace.directory,
        'src/root.tsx',
        `export function Root() {
  return <div id="first" id="second" />
}

export const anyRoot: any = 1
`,
      )

      writeFixtureFile(
        workspace.directory,
        'child/package.json',
        JSON.stringify(manifest({ dependencies: { vue: '^3.0.0' } })),
      )
      const childConfig = writeFixtureFile(
        workspace.directory,
        'child/oxlint.config.ts',
        rootConfigSource(`{
  overrides: {
    vue: { 'vue/no-import-compiler-macros': 'error' },
    react: { 'react/jsx-no-duplicate-props': 'error' },
    typescript: { 'typescript/no-explicit-any': 'error' },
  },
}`),
      )
      writeFixtureFile(
        workspace.directory,
        'child/src/child.vue',
        `<script setup>
import { defineProps } from 'vue'

defineProps()
</script>
<template><div /></template>
`,
      )
      writeFixtureFile(
        workspace.directory,
        'child/src/child.tsx',
        `export function Child() {
  return <div id="first" id="second" />
}

export const anyChild: any = 1
`,
      )

      writeFixtureFile(external.directory, 'package.json', JSON.stringify(manifest({ name: 'external' })))

      const probeRuleIds = new Set([
        'react/jsx-no-duplicate-props',
        'typescript/no-explicit-any',
        'vue/no-import-compiler-macros',
      ])
      const probes = (result: ReturnType<typeof lintNativeWorkspace>) =>
        summaries({
          diagnostics: result.diagnostics.filter((diagnostic) => probeRuleIds.has(diagnostic.ruleId)),
        })

      const fromWorkspace = lintNativeWorkspace(workspace.directory, ['src', 'child/src'])
      expect(fromWorkspace.files).toBe(3)
      expect(probes(fromWorkspace)).toStrictEqual([
        {
          file: 'child/src/child.vue',
          ruleId: 'vue/no-import-compiler-macros',
          severity: 'error',
          line: 2,
        },
        {
          file: 'src/root.tsx',
          ruleId: 'react/jsx-no-duplicate-props',
          severity: 'error',
          line: 2,
        },
        {
          file: 'src/root.tsx',
          ruleId: 'typescript/no-explicit-any',
          severity: 'error',
          line: 5,
        },
      ])

      const childDirectory = join(workspace.directory, 'child')
      const fromChild = lintNativeWorkspace(childDirectory, ['src'], childDirectory)
      expect(fromChild.files).toBe(2)
      expect(probes(fromChild)).toStrictEqual([
        {
          file: 'src/child.vue',
          ruleId: 'vue/no-import-compiler-macros',
          severity: 'error',
          line: 2,
        },
      ])

      const explicitChild = lintNativeWorkspace(workspace.directory, ['-c', childConfig, 'src', 'child/src'])
      expect(explicitChild.files).toBe(3)
      expect(probes(explicitChild)).toStrictEqual([
        {
          file: 'child/src/child.vue',
          ruleId: 'vue/no-import-compiler-macros',
          severity: 'error',
          line: 2,
        },
      ])

      const fromExternalRoot = lintNativeWorkspace(
        workspace.directory,
        ['-c', rootConfig, join(workspace.directory, 'src')],
        external.directory,
      )
      expect(fromExternalRoot.files).toBe(1)
      expect(
        fromExternalRoot.diagnostics
          .filter((diagnostic) => probeRuleIds.has(diagnostic.ruleId))
          .map(({ file, ruleId, severity, line }) => ({
            matchesRootFile: file.endsWith('src/root.tsx'),
            ruleId,
            severity,
            line,
          })),
      ).toStrictEqual([
        {
          matchesRootFile: true,
          ruleId: 'react/jsx-no-duplicate-props',
          severity: 'error',
          line: 2,
        },
        {
          matchesRootFile: true,
          ruleId: 'typescript/no-explicit-any',
          severity: 'error',
          line: 5,
        },
      ])

      const fromExternalChild = lintNativeWorkspace(
        workspace.directory,
        ['-c', childConfig, join(workspace.directory, 'child/src')],
        external.directory,
      )
      expect(fromExternalChild.files).toBe(2)
      expect(
        fromExternalChild.diagnostics
          .filter((diagnostic) => probeRuleIds.has(diagnostic.ruleId))
          .map(({ ruleId, severity, line }) => ({
            ruleId,
            severity,
            line,
          })),
      ).toStrictEqual([{ ruleId: 'vue/no-import-compiler-macros', severity: 'error', line: 2 }])
    } finally {
      workspace.remove()
      external.remove()
    }
  })
})
