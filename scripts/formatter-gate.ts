import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url))
const PACKAGE_ENTRY_PATH = join(REPO_ROOT, 'packages/config/dist/index.mjs')
const resolver = createRequire(join(REPO_ROOT, 'package.json'))

const OXLINT_BIN = join(dirname(resolver.resolve('oxlint/package.json')), 'bin', 'oxlint')
const OXFMT_BIN = join(dirname(resolver.resolve('oxfmt/package.json')), 'bin', 'oxfmt')

/**
 * Cleanable fixtures that exercise the JS, TS and Vue lint/format handoff, including the Vue
 * template and hex literal that previously oscillated between stylistic lint and Oxfmt.
 */
export const FORMATTER_FIXTURE_FILES: Readonly<Record<string, string>> = {
  'src/example.js': `const color = 0xABCDEF
let count = 1
const label = "example"
export const options = { color: color, count: count, label: label }
`,
  'src/example.ts': `const color = 0xABCDEF
let count = 1
export interface Options {
  color: number
  count: number
}
export const options: Options = { color: color, count: count }
`,
  'src/Card.vue': `<script setup lang="ts">
const color = 0xABCDEF
let title = "Card"
const card = { color: color, title: title }
</script>

<template>
  <div class="card" :data-color="card.color"><span class="title">{{ card.title }}</span></div>
</template>
`,
}

const OXFMT_CONFIG = {
  printWidth: 100,
  semi: false,
  singleQuote: true,
  arrowParens: 'avoid',
  quoteProps: 'consistent',
  objectWrap: 'preserve',
  experimentalOperatorPosition: 'start',
  sortPackageJson: false,
}

export interface ToolResult {
  status: number | null
  stdout: string
  stderr: string
}

export interface FormatterGateResult {
  projectDirectory: string
  initial: Record<string, Buffer>
  lintFixFirst: Record<string, Buffer>
  firstFormatted: Record<string, Buffer>
  finalLint: ToolResult
  finalFormat: ToolResult
  lintFixSecond: Record<string, Buffer>
  formatWriteSecond: Record<string, Buffer>
  repeatedLint: ToolResult
  repeatedFormat: ToolResult
}

export interface FormatterGateOptions {
  /** Keep the scratch project on disk for inspection; defaults to removing it. */
  keepProject?: boolean
}

type Snapshot = Record<string, string | Uint8Array>

function bytesOf(value: string | Uint8Array): Buffer {
  return typeof value === 'string' ? Buffer.from(value, 'utf8') : Buffer.from(value)
}

function differingFiles(firstFormatted: Snapshot, candidate: Snapshot): string[] {
  const paths = [...new Set([...Object.keys(firstFormatted), ...Object.keys(candidate)])].toSorted()
  return paths.filter(path => {
    const expected = firstFormatted[path]
    const actual = candidate[path]
    if (expected === undefined || actual === undefined) {
      return true
    }
    return !bytesOf(expected).equals(bytesOf(actual))
  })
}

/**
 * Fails when a repeated write changed any fixture byte away from the first formatted result.
 *
 * The comparison is made after each tool, not only after the second formatter write, so a rewrite
 * by Oxlint cannot be hidden when Oxfmt writes the original bytes back.
 */
export function verifyRepeatedWrites(
  firstFormatted: Snapshot,
  repeatedLintFix: Snapshot,
  repeatedFormatWrite: Snapshot,
  label = 'repeated write',
): void {
  for (const [candidate, step] of [
    [repeatedLintFix, 'lint fix'],
    [repeatedFormatWrite, 'format write'],
  ] as const) {
    const changed = differingFiles(firstFormatted, candidate)
    if (changed.length > 0) {
      throw new Error(`${label} (${step}) changed bytes in ${changed.join(', ')}.`)
    }
  }
}

function runTool(bin: string, args: string[], cwd: string): ToolResult {
  const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8' })
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  }
}

function expectClean(name: string, result: ToolResult): void {
  if (result.status !== 0) {
    throw new Error(`${name} exited with ${result.status}: ${result.stderr}${result.stdout}`)
  }
}

function snapshot(projectDirectory: string): Record<string, Buffer> {
  return Object.fromEntries(
    Object.keys(FORMATTER_FIXTURE_FILES)
      .toSorted()
      .map(path => [path, readFileSync(join(projectDirectory, path))]),
  )
}

/** Runs the Oxlint/Oxfmt handoff gate against a clean scratch consumer project. */
export function runFormatterGate(options: FormatterGateOptions = {}): FormatterGateResult {
  if (!existsSync(PACKAGE_ENTRY_PATH)) {
    throw new Error(
      `The built package Root entry is missing at ${PACKAGE_ENTRY_PATH}; run the build first.`,
    )
  }
  const projectDirectory = mkdtempSync(join(tmpdir(), 'lumirelle-formatter-gate-'))
  try {
    writeFileSync(
      join(projectDirectory, 'package.json'),
      JSON.stringify(
        {
          name: 'formatter-gate-fixture',
          private: true,
          type: 'module',
          dependencies: { vue: '*' },
          devDependencies: { typescript: '*' },
        },
        null,
        2,
      ),
    )
    writeFileSync(
      join(projectDirectory, 'oxlint.config.ts'),
      `import oxlint from ${JSON.stringify(pathToFileURL(PACKAGE_ENTRY_PATH).href)}

export default oxlint()
`,
    )
    writeFileSync(join(projectDirectory, '.oxfmtrc.json'), JSON.stringify(OXFMT_CONFIG, null, 2))
    for (const [path, contents] of Object.entries(FORMATTER_FIXTURE_FILES)) {
      const file = join(projectDirectory, path)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, contents)
    }

    const initial = snapshot(projectDirectory)

    expectClean('oxlint --fix', runTool(OXLINT_BIN, ['--fix', 'src'], projectDirectory))
    const lintFixFirst = snapshot(projectDirectory)

    expectClean('oxfmt --write', runTool(OXFMT_BIN, ['--write', 'src'], projectDirectory))
    const firstFormatted = snapshot(projectDirectory)

    const finalLint = runTool(OXLINT_BIN, ['--deny-warnings', 'src'], projectDirectory)
    expectClean('oxlint --deny-warnings', finalLint)
    const finalFormat = runTool(OXFMT_BIN, ['--check', 'src'], projectDirectory)
    expectClean('oxfmt --check', finalFormat)

    expectClean('repeated oxlint --fix', runTool(OXLINT_BIN, ['--fix', 'src'], projectDirectory))
    const lintFixSecond = snapshot(projectDirectory)
    verifyRepeatedWrites(firstFormatted, lintFixSecond, lintFixSecond, 'second oxlint --fix')

    expectClean('repeated oxfmt --write', runTool(OXFMT_BIN, ['--write', 'src'], projectDirectory))
    const formatWriteSecond = snapshot(projectDirectory)
    verifyRepeatedWrites(
      firstFormatted,
      formatWriteSecond,
      formatWriteSecond,
      'second oxfmt --write',
    )

    const repeatedLint = runTool(OXLINT_BIN, ['--deny-warnings', 'src'], projectDirectory)
    expectClean('repeated oxlint --deny-warnings', repeatedLint)
    const repeatedFormat = runTool(OXFMT_BIN, ['--check', 'src'], projectDirectory)
    expectClean('repeated oxfmt --check', repeatedFormat)

    return {
      projectDirectory,
      initial,
      lintFixFirst,
      firstFormatted,
      finalLint,
      finalFormat,
      lintFixSecond,
      formatWriteSecond,
      repeatedLint,
      repeatedFormat,
    }
  } finally {
    if (!options.keepProject) {
      rmSync(projectDirectory, { recursive: true, force: true })
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const result = runFormatterGate()
  const changedByLint = differingFiles(result.initial, result.lintFixFirst)
  const changedByFormat = differingFiles(result.lintFixFirst, result.firstFormatted)
  process.stdout.write(
    `formatter gate passed: oxlint fixed ${changedByLint.length} fixture(s), oxfmt formatted ${changedByFormat.length} fixture(s), repeated writes stayed byte-identical\n`,
  )
}
