import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { OXFMT_BIN, OXLINT_BIN, PACKAGE_ENTRY_PATH } from '../scripts/tooling'

type Snapshot = Record<string, Buffer>

interface ToolResult {
  status: number | null
  stdout: string
  stderr: string
}

/**
 * Cleanable fixtures that exercise the JS, TS and Vue lint/format handoff, including the Vue
 * template and hex literal that previously oscillated between stylistic lint and Oxfmt.
 */
const FORMATTER_FIXTURE_FILES: Readonly<Record<string, string>> = {
  'src/imports.ts': `import { join, basename } from 'node:path'
import { readFileSync } from 'node:fs'

import { strictEqual } from 'node:assert'

export const helpers = { basename, join, readFileSync, strictEqual }
`,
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

function differingFiles(first: Snapshot, candidate: Snapshot): string[] {
  const paths = [...new Set([...Object.keys(first), ...Object.keys(candidate)])].toSorted()
  return paths.filter((path) => {
    const expected = first[path]
    const actual = candidate[path]
    return expected === undefined || actual === undefined || !expected.equals(actual)
  })
}

/**
 * Fails immediately when one repeated write changed any fixture byte away from the first
 * formatted result.
 *
 * Call this after each repeated tool so a rewrite by Oxlint cannot be hidden when the following
 * Oxfmt write restores the original bytes.
 */
function verifyRepeatedWrite(firstFormatted: Snapshot, candidate: Snapshot, label = 'repeated write'): void {
  const changed = differingFiles(firstFormatted, candidate)
  if (changed.length > 0) {
    throw new Error(`${label} changed bytes in ${changed.join(', ')}.`)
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

function snapshot(projectDirectory: string): Snapshot {
  return Object.fromEntries(
    Object.keys(FORMATTER_FIXTURE_FILES)
      .toSorted()
      .map((path) => [path, readFileSync(join(projectDirectory, path))]),
  )
}

function runFormatterHandoff() {
  if (!existsSync(PACKAGE_ENTRY_PATH)) {
    throw new Error(`The built package Root entry is missing at ${PACKAGE_ENTRY_PATH}; run the build first.`)
  }
  const projectDirectory = mkdtempSync(join(tmpdir(), 'lumirelle-formatter-handoff-'))
  try {
    writeFileSync(
      join(projectDirectory, 'package.json'),
      JSON.stringify(
        {
          name: 'formatter-handoff-fixture',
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
      `import { oxlint } from ${JSON.stringify(pathToFileURL(PACKAGE_ENTRY_PATH).href)}

export default oxlint()
`,
    )
    writeFileSync(
      join(projectDirectory, 'oxfmt.config.ts'),
      `import { oxfmt } from ${JSON.stringify(pathToFileURL(PACKAGE_ENTRY_PATH).href)}

export default oxfmt()
`,
    )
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
    verifyRepeatedWrite(firstFormatted, lintFixSecond, 'second oxlint --fix')

    expectClean('repeated oxfmt --write', runTool(OXFMT_BIN, ['--write', 'src'], projectDirectory))
    const formatWriteSecond = snapshot(projectDirectory)
    verifyRepeatedWrite(firstFormatted, formatWriteSecond, 'second oxfmt --write')

    const repeatedLint = runTool(OXLINT_BIN, ['--deny-warnings', 'src'], projectDirectory)
    expectClean('repeated oxlint --deny-warnings', repeatedLint)
    const repeatedFormat = runTool(OXFMT_BIN, ['--check', 'src'], projectDirectory)
    expectClean('repeated oxfmt --check', repeatedFormat)

    return {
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
    rmSync(projectDirectory, { recursive: true, force: true })
  }
}

describe('the Oxlint and Oxfmt formatter handoff', () => {
  it('includes JS, TS and Vue fixtures with a hex literal and a Vue template', () => {
    const files = Object.keys(FORMATTER_FIXTURE_FILES)
    expect(files.some((file) => file.endsWith('.js'))).toBe(true)
    expect(files.some((file) => file.endsWith('.ts'))).toBe(true)
    expect(files.some((file) => file.endsWith('.vue'))).toBe(true)
    expect(files.some((file) => /\b0x[\da-f]+\b/iu.test(FORMATTER_FIXTURE_FILES[file] ?? ''))).toBe(true)
    const vue = files.find((file) => file.endsWith('.vue'))
    expect(FORMATTER_FIXTURE_FILES[vue!]).toContain('<template>')
  })

  it('converges cleanly and stays byte-identical after each repeated write', () => {
    const result = runFormatterHandoff()

    expect(result.firstFormatted).not.toEqual(result.initial)
    expect(result.firstFormatted['src/imports.ts']!.toString()).toContain(
      `import { readFileSync } from 'node:fs'
import { join, basename } from 'node:path'

import { strictEqual } from 'node:assert'`,
    )
    expect(result.lintFixSecond).toEqual(result.firstFormatted)
    expect(result.formatWriteSecond).toEqual(result.firstFormatted)
    expect(result.finalLint.status).toBe(0)
    expect(result.finalFormat.status).toBe(0)
    expect(result.repeatedLint.status).toBe(0)
    expect(result.repeatedFormat.status).toBe(0)
  })

  it('fails immediately when a repeated lint write rewrites bytes even if format would restore them', () => {
    const baseline = { 'src/Card.vue': Buffer.from('formatted') }
    const rewritten = { 'src/Card.vue': Buffer.from('rewritten') }

    expect(() => {
      verifyRepeatedWrite(baseline, rewritten, 'second oxlint --fix')
    }).toThrow(/second oxlint --fix.*Card\.vue/u)
    expect(() => {
      verifyRepeatedWrite(baseline, baseline, 'second oxfmt --write')
    }).not.toThrow()
    expect(() => {
      verifyRepeatedWrite(baseline, rewritten, 'second oxfmt --write')
    }).toThrow(/second oxfmt --write.*Card\.vue/u)
  })
})
