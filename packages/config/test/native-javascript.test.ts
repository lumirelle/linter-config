import type { OxlintConfig } from 'oxlint'
import type { Rules } from '../src'
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { minimatch } from 'minimatch'
import { describe, expect, it } from 'vitest'
import { base, conditions, rules as inventory } from '../src/native/rules'
import { createNativeProject, lintNativeProject, PACKAGE_ENTRY_URL } from './helpers/native-oxlint'
import { scratchDirectory } from './helpers/oxlint-binary'

const MODULE_MANIFEST = { name: 'native-consumer', private: true, type: 'module' }
const COMMONJS_MANIFEST = { name: 'native-consumer', private: true, type: 'commonjs' }
const PATH_CONCAT_SOURCE = [
  'const base = `$',
  '{__dirname}/file`\nmodule.exports = { base }\n',
].join('')

function writeFile(directory: string, file: string, contents: string): string {
  const path = join(directory, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, contents)
  return path
}

/** Resolves the built factory from a fixture config and returns its native Oxlint configuration. */
function resolveConfig(
  options: Record<string, unknown>,
  manifest: Record<string, unknown> = MODULE_MANIFEST,
): OxlintConfig {
  const { directory, remove } = scratchDirectory('lumirelle-native-js-')
  try {
    writeFile(directory, 'package.json', JSON.stringify(manifest))
    const configPath = writeFile(
      directory,
      'oxlint.config.mjs',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint(${JSON.stringify(options)})
`,
    )
    const script = `const module = await import(${JSON.stringify(pathToFileURL(configPath).href)})
const config = await module.default
process.stdout.write(JSON.stringify(config))
`
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval', script], {
      cwd: directory,
      encoding: 'utf8',
    })
    if (result.status !== 0) {
      throw new Error(`Resolving the fixture configuration failed: ${result.stderr}`)
    }
    return JSON.parse(result.stdout) as OxlintConfig
  } finally {
    remove()
  }
}

function matchesFile(file: string, patterns: readonly string[]): boolean {
  return patterns.some(pattern => minimatch(file, pattern.replace(/^\.\//u, ''), { dot: true }))
}

/** Resolves the effective rule entries Oxlint applies to one file, in config order. */
function effectiveRules(config: OxlintConfig, file: string): Rules {
  const rules: Rules = { ...config.rules }
  for (const override of config.overrides ?? []) {
    const files = override.files ?? ['**/*']
    if (matchesFile(file, files) && !matchesFile(file, override.excludeFiles ?? [])) {
      Object.assign(rules, override.rules ?? {})
    }
  }
  return rules
}

function mergeRules(...sources: object[]): Rules {
  return Object.assign({}, ...sources) as Rules
}

type ManifestKind = 'module' | 'commonjs'

interface ExpectedOptions {
  node?: boolean
  test?: boolean
  typeAware?: 'off' | 'on'
}

/** Independently composes the approved JavaScript, Node, module-kind and test selections. */
function expectedJavaScriptRules(
  file: string,
  manifestKind: ManifestKind,
  options: ExpectedOptions = {},
): Rules {
  const {
    node = true,
    test = file.includes('.test.') || file.includes('__tests__'),
    typeAware = 'off',
  } = options
  const extension = file.split('.').at(-1)
  const ambiguous = extension === 'js' || extension === 'jsx'
  const sources: object[] = [inventory.javascript, conditions.javascript.typeAware[typeAware]]
  if (test) {
    sources.push(conditions.tests.rules)
  }
  if (node) {
    sources.push(inventory.node)
    if (extension === 'cjs' || (ambiguous && manifestKind === 'commonjs')) {
      sources.push(conditions.node.commonjsOnly)
    }
  }
  if (extension === 'mjs' || (ambiguous && manifestKind === 'module')) {
    sources.push(conditions.javascript.esmOnly)
  }
  return mergeRules(...sources)
}

describe('native JavaScript baseline inventory', () => {
  it('uses the approved non-semantic fallback and semantic JavaScript condition', () => {
    const offConfig = resolveConfig({ node: false, typescript: false })
    expect(effectiveRules(offConfig, 'src/app.js')).toEqual(
      expectedJavaScriptRules('src/app.js', 'module', { node: false }),
    )
    expect(effectiveRules(offConfig, 'src/app.js')).toMatchObject({
      'no-throw-literal': 'error',
      'prefer-promise-reject-errors': 'error',
    })

    const onConfig = resolveConfig({ node: false, typescript: false, typeAware: true })
    expect(effectiveRules(onConfig, 'src/app.js')).toEqual(
      expectedJavaScriptRules('src/app.js', 'module', { node: false, typeAware: 'on' }),
    )
    expect(effectiveRules(onConfig, 'src/app.js')).toMatchObject({
      'no-throw-literal': 'off',
      'prefer-promise-reject-errors': 'off',
      'typescript/only-throw-error': 'error',
      'typescript/prefer-promise-reject-errors': 'error',
    })
  })

  it('matches the approved JavaScript selections for JS and JSX files', () => {
    const config = resolveConfig({ node: false, typescript: false })

    for (const file of [
      'src/app.js',
      'src/app.jsx',
      'src/app.mjs',
      'src/app.cjs',
      'src/app.test.js',
      'src/__tests__/app.js',
    ]) {
      expect(effectiveRules(config, file), file).toEqual(
        expectedJavaScriptRules(file, 'module', { node: false }),
      )
    }
  })

  it('keeps all built-in plugins, correctness disabled and browser plus Node globals', () => {
    const config = resolveConfig({ node: false, typescript: false })
    expect(config.categories).toEqual(base.categories)
    expect(new Set(config.plugins)).toEqual(new Set(base.plugins))
    const baseEnv = (config.overrides ?? []).find(override =>
      (override.files ?? []).includes('**/*'),
    )?.env
    expect(baseEnv).toEqual(base.env)
  })

  it('applies Node rules by default and scopes CommonJS-only Node rules by kind', () => {
    const moduleConfig = resolveConfig({ typescript: false })
    for (const file of [
      'src/app.js',
      'src/app.jsx',
      'src/app.mjs',
      'src/app.cjs',
      'src/app.test.js',
    ]) {
      expect(effectiveRules(moduleConfig, file), file).toEqual(
        expectedJavaScriptRules(file, 'module'),
      )
    }

    const commonjsConfig = resolveConfig({ typescript: false }, COMMONJS_MANIFEST)
    for (const file of [
      'src/app.js',
      'src/app.jsx',
      'src/app.mjs',
      'src/app.cjs',
      'src/app.test.js',
    ]) {
      expect(effectiveRules(commonjsConfig, file), file).toEqual(
        expectedJavaScriptRules(file, 'commonjs'),
      )
    }

    const disabled = resolveConfig({ node: false, typescript: false })
    for (const file of ['src/app.js', 'src/app.cjs']) {
      const rules = effectiveRules(disabled, file)
      expect(rules, file).toEqual(expectedJavaScriptRules(file, 'module', { node: false }))
      expect(rules, file).not.toHaveProperty('node/no-path-concat')
      expect(rules, file).not.toHaveProperty('node/no-exports-assign')
    }
  })

  it('applies the ESM-only condition to explicit and manifest-module JS files', () => {
    const moduleConfig = resolveConfig({ node: false, typescript: false })
    expect(effectiveRules(moduleConfig, 'src/app.js')).toMatchObject(conditions.javascript.esmOnly)
    expect(effectiveRules(moduleConfig, 'src/app.jsx')).toMatchObject(conditions.javascript.esmOnly)
    expect(effectiveRules(moduleConfig, 'src/app.mjs')).toMatchObject(conditions.javascript.esmOnly)
    expect(effectiveRules(moduleConfig, 'src/app.cjs')).not.toHaveProperty('unicorn/prefer-module')

    const commonjsConfig = resolveConfig({ node: false, typescript: false }, COMMONJS_MANIFEST)
    expect(effectiveRules(commonjsConfig, 'src/app.js')).not.toHaveProperty('unicorn/prefer-module')
    expect(effectiveRules(commonjsConfig, 'src/app.jsx')).not.toHaveProperty(
      'unicorn/prefer-module',
    )
    expect(effectiveRules(commonjsConfig, 'src/app.mjs')).toMatchObject(
      conditions.javascript.esmOnly,
    )
    expect(effectiveRules(commonjsConfig, 'src/app.cjs')).not.toHaveProperty(
      'unicorn/prefer-module',
    )
  })

  it('applies block, module and global override precedence to JavaScript and Node rules', () => {
    const config = resolveConfig({
      node: { overrides: { 'node/no-path-concat': 'warn' } },
      overrides: {
        javascript: { 'no-debugger': 'warn', 'no-alert': 'error' },
        node: { 'node/no-path-concat': 'off', 'node/handle-callback-err': 'warn' },
      },
      javascript: { overrides: { 'no-alert': 'warn' } },
    })
    const rules = effectiveRules(config, 'src/app.cjs')
    expect(rules['no-debugger']).toBe('warn')
    expect(rules['no-alert']).toBe('warn')
    expect(rules['node/no-path-concat']).toBe('warn')
    expect(rules['node/handle-callback-err']).toBe('warn')
  })
})

describe('native JavaScript and Node diagnostics in Oxlint 1.98', () => {
  it('reports positive and negative fixtures across every JavaScript plugin', () => {
    const fixture = createNativeProject(
      'lumirelle-native-js-plugins-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint({ typescript: false })
`,
      {
        'src/eslint-positive.js': 'debugger\n',
        'src/eslint-negative.js': 'export const value = 1\n',
        'src/oxc-positive.js': 'const value = 1 * 0\nexport { value }\n',
        'src/oxc-negative.js': 'export function sum(a, b) {\n  return a + b\n}\n',
        'src/unicorn-positive.js': 'export const fraction = 1.0\n',
        'src/unicorn-negative.js': 'export const fraction = 1.5\n',
        'src/helper.js': 'export const helper = 1\n',
        'src/import-positive.js': "export const value = 1\nimport './helper.js'\n",
        'src/import-negative.js': "import './helper.js'\n\nexport const value = 1\n",
        'src/promise-positive.js':
          'export const promise = new Promise((res, rej) => {\n  res(rej)\n})\n',
        'src/promise-negative.js':
          'export const promise = new Promise((resolve) => {\n  resolve(1)\n})\n',
        'src/jsdoc-positive.js':
          '/**\n * @bogus\n */\nexport function identity(value) {\n  return value\n}\n',
        'src/jsdoc-negative.js':
          '/**\n * Return the same value.\n */\nexport function identity(value) {\n  return value\n}\n',
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      const byFile = (file: string) =>
        result.diagnostics.filter(diagnostic => diagnostic.file === file)

      for (const [file, ruleId] of [
        ['src/eslint-positive.js', 'no-debugger'],
        ['src/oxc-positive.js', 'oxc/erasing-op'],
        ['src/unicorn-positive.js', 'unicorn/no-zero-fractions'],
        ['src/import-positive.js', 'import/first'],
        ['src/promise-positive.js', 'promise/param-names'],
        ['src/jsdoc-positive.js', 'jsdoc/check-tag-names'],
      ] as const) {
        expect(byFile(file).length, file).toBeGreaterThan(0)
        expect(
          byFile(file).map(diagnostic => diagnostic.ruleId),
          file,
        ).toEqual(expect.arrayContaining([ruleId]))
      }
      for (const file of [
        'src/eslint-negative.js',
        'src/helper.js',
        'src/import-negative.js',
        'src/jsdoc-negative.js',
        'src/oxc-negative.js',
        'src/promise-negative.js',
        'src/unicorn-negative.js',
      ]) {
        expect(byFile(file), file).toEqual([])
      }
    } finally {
      fixture.remove()
    }
  })

  it('reports Node plugin fixtures and honors the CommonJS-only condition', () => {
    const moduleFixture = createNativeProject(
      'lumirelle-native-node-module-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint({ typescript: false })
`,
      {
        'src/node-path.cjs': PATH_CONCAT_SOURCE,
        'src/node-require.cjs':
          "const path = new require('node:path')\nmodule.exports = { path }\n",
        'src/node-callback.js':
          "import { readFile } from 'node:fs'\n\nexport function load(file, next) {\n  readFile(file, 'utf8', (err, data) => {\n    next(null, data)\n  })\n}\n",
        'src/node-negative.js':
          "import { join } from 'node:path'\n\nexport const file = join('a', 'b')\n",
        'src/exports.cjs': 'exports = { value: 1 }\n',
        'src/cjs-negative.cjs': 'module.exports = { value: 1 }\n',
        'src/esm-js.js': 'module.exports = { value: 1 }\n',
        'src/esm-jsx.jsx': 'module.exports = { value: 1 }\n',
        'src/esm-mjs.mjs': 'module.exports = { value: 1 }\n',
        'src/esm-negative.mjs': 'export const value = 1\n',
        'src/exports-module.js': 'exports = { value: 1 }\n',
      },
    )

    try {
      const result = lintNativeProject(moduleFixture.directory, ['src'])
      expect(result.status).toBe(1)
      const diagnosticsFor = (file: string) =>
        result.diagnostics.filter(diagnostic => diagnostic.file === file)
      const ruleIdsFor = (file: string) => diagnosticsFor(file).map(diagnostic => diagnostic.ruleId)

      expect(ruleIdsFor('src/node-path.cjs')).toContain('node/no-path-concat')
      expect(ruleIdsFor('src/node-require.cjs')).toContain('node/no-new-require')
      expect(ruleIdsFor('src/node-callback.js')).toContain('node/handle-callback-err')
      expect(diagnosticsFor('src/node-negative.js')).toEqual([])
      expect(ruleIdsFor('src/exports.cjs')).toEqual(
        expect.arrayContaining(['node/exports-style', 'node/no-exports-assign']),
      )
      expect(diagnosticsFor('src/cjs-negative.cjs')).toEqual([])
      expect(ruleIdsFor('src/exports-module.js')).not.toContain('node/exports-style')
      expect(ruleIdsFor('src/exports-module.js')).not.toContain('node/no-exports-assign')
      expect(ruleIdsFor('src/esm-js.js')).toContain('unicorn/prefer-module')
      expect(ruleIdsFor('src/esm-jsx.jsx')).toContain('unicorn/prefer-module')
      expect(ruleIdsFor('src/esm-mjs.mjs')).toContain('unicorn/prefer-module')
      expect(diagnosticsFor('src/esm-negative.mjs')).toEqual([])
    } finally {
      moduleFixture.remove()
    }

    const commonjsFixture = createNativeProject(
      'lumirelle-native-node-commonjs-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint({ typescript: false })
`,
      {
        'src/cjs-js.js': 'exports = { value: 1 }\n',
        'src/cjs-jsx.jsx': 'exports = { value: 1 }\n',
        'src/cjs-clean.js': 'module.exports = { value: 1 }\n',
        'src/cjs-mjs.mjs': 'module.exports = { value: 1 }\n',
        'src/exports-mjs.mjs': 'exports = { value: 1 }\n',
      },
      COMMONJS_MANIFEST,
    )

    try {
      const result = lintNativeProject(commonjsFixture.directory, ['src'])
      expect(result.status).toBe(1)
      const ruleIdsFor = (file: string) =>
        result.diagnostics
          .filter(diagnostic => diagnostic.file === file)
          .map(diagnostic => diagnostic.ruleId)

      for (const file of ['src/cjs-js.js', 'src/cjs-jsx.jsx']) {
        expect(ruleIdsFor(file), file).toEqual(
          expect.arrayContaining(['node/exports-style', 'node/no-exports-assign']),
        )
      }
      expect(
        result.diagnostics.filter(diagnostic => diagnostic.file === 'src/cjs-clean.js'),
      ).toEqual([])
      expect(ruleIdsFor('src/cjs-mjs.mjs')).toEqual(['unicorn/prefer-module'])
      expect(ruleIdsFor('src/exports-mjs.mjs')).toEqual(['unicorn/prefer-module'])
    } finally {
      commonjsFixture.remove()
    }
  })

  it('keeps browser and Node globals with node disabled and cannot disable JavaScript', () => {
    const fixture = createNativeProject(
      'lumirelle-native-node-toggle-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint({ node: false, javascript: false, typescript: false })
`,
      {
        'src/globals.js': 'export const cwd = process.cwd()\nexport const title = document.title\n',
        'src/path.cjs': PATH_CONCAT_SOURCE,
        'src/debug.js': 'debugger\n',
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      expect(result.diagnostics).toEqual([
        {
          file: 'src/debug.js',
          ruleId: 'no-debugger',
          severity: 'error',
          line: 1,
          column: 1,
        },
      ])
    } finally {
      fixture.remove()
    }

    const enabled = createNativeProject(
      'lumirelle-native-node-enabled-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint({ typescript: false })
`,
      {
        'src/globals.js': 'export const cwd = process.cwd()\nexport const title = document.title\n',
        'src/path.cjs': PATH_CONCAT_SOURCE,
      },
    )

    try {
      const result = lintNativeProject(enabled.directory, ['src'])
      expect(result.status).toBe(1)
      expect(result.diagnostics).toEqual([
        {
          file: 'src/path.cjs',
          ruleId: 'node/no-path-concat',
          severity: 'error',
          line: 1,
          column: 14,
        },
      ])
    } finally {
      enabled.remove()
    }
  })

  it('exercises custom options, test exceptions and explicit overrides', () => {
    const fixture = createNativeProject(
      'lumirelle-native-js-options-',
      `import oxlint from ${JSON.stringify(PACKAGE_ENTRY_URL)}

export default oxlint({
  typescript: false,
  overrides: {
    javascript: { 'no-debugger': 'warn' },
    node: { 'node/no-path-concat': 'off' },
  },
  node: { overrides: { 'node/handle-callback-err': ['error', '^err$'] } },
})
`,
      {
        'src/options.js':
          'export function log(value) {\n  console.log(value)\n  console.warn(value)\n  console.error(value)\n}\n',
        'src/options-negative.js':
          'export function log(value) {\n  console.warn(value)\n  console.error(value)\n}\n',
        'src/cond.js': 'let value = 0\nif ((value = 1)) {\n  value += 1\n}\nconsole.warn(value)\n',
        'src/cond-negative.js':
          'let value = 0\nif (value === 1) {\n  value += 1\n}\nconsole.warn(value)\n',
        'src/args.js': 'export function ignore(argument) {\n  return 1\n}\n',
        'src/nested.js':
          'function a(callback) {\n  return callback()\n}\nfunction b(callback) {\n  return callback()\n}\nfunction c(callback) {\n  return callback()\n}\nfunction d(callback) {\n  return callback()\n}\na(() => b(() => c(() => d(() => 1))))\n',
        'src/nested.test.js':
          'function a(callback) {\n  return callback()\n}\nfunction b(callback) {\n  return callback()\n}\nfunction c(callback) {\n  return callback()\n}\nfunction d(callback) {\n  return callback()\n}\na(() => b(() => c(() => d(() => 1))))\n',
        'src/debug.js': 'debugger\nconsole.log("x")\n',
        'src/path.cjs': PATH_CONCAT_SOURCE,
        'src/callback.js':
          "import { readFile } from 'node:fs'\n\nexport function load(file, next) {\n  readFile(file, 'utf8', (error, data) => {\n    next(null, data)\n  })\n}\n",
      },
    )

    try {
      const result = lintNativeProject(fixture.directory, ['src'])
      expect(result.status).toBe(1)
      const diagnosticsFor = (file: string) =>
        result.diagnostics.filter(diagnostic => diagnostic.file === file)
      const ruleIdsFor = (file: string) => diagnosticsFor(file).map(diagnostic => diagnostic.ruleId)

      expect(diagnosticsFor('src/options.js')).toEqual([
        {
          file: 'src/options.js',
          ruleId: 'no-console',
          severity: 'error',
          line: 2,
          column: 3,
        },
      ])
      expect(diagnosticsFor('src/options-negative.js')).toEqual([])
      expect(ruleIdsFor('src/cond.js')).toContain('no-cond-assign')
      expect(ruleIdsFor('src/cond-negative.js')).not.toContain('no-cond-assign')
      expect(diagnosticsFor('src/args.js')).toEqual([])
      expect(ruleIdsFor('src/nested.js')).toContain('max-nested-callbacks')
      expect(ruleIdsFor('src/nested.test.js')).not.toContain('max-nested-callbacks')
      expect(
        diagnosticsFor('src/debug.js').map(({ ruleId, severity }) => ({ ruleId, severity })),
      ).toEqual([
        { ruleId: 'no-debugger', severity: 'warning' },
        { ruleId: 'no-console', severity: 'error' },
      ])
      expect(ruleIdsFor('src/path.cjs')).not.toContain('node/no-path-concat')
      expect(ruleIdsFor('src/callback.js')).not.toContain('node/handle-callback-err')
    } finally {
      fixture.remove()
    }
  })
})
