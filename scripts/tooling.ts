import { Buffer } from 'node:buffer'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url))
export const PACKAGE_ENTRY_PATH = join(REPO_ROOT, 'packages/config/dist/index.mjs')
const resolver = createRequire(join(REPO_ROOT, 'package.json'))

export const OXLINT_BIN = join(dirname(resolver.resolve('oxlint/package.json')), 'bin', 'oxlint')
export const OXFMT_BIN = join(dirname(resolver.resolve('oxfmt/package.json')), 'bin', 'oxfmt')

export type Snapshot = Record<string, string | Uint8Array>

function bytesOf(value: string | Uint8Array): Buffer {
  return typeof value === 'string' ? Buffer.from(value, 'utf8') : Buffer.from(value)
}

/** File paths whose bytes differ between two snapshots, sorted for stable reporting. */
export function differingFiles(first: Snapshot, candidate: Snapshot): string[] {
  const paths = [...new Set([...Object.keys(first), ...Object.keys(candidate)])].toSorted()
  return paths.filter(path => {
    const expected = first[path]
    const actual = candidate[path]
    if (expected === undefined || actual === undefined) {
      return true
    }
    return !bytesOf(expected).equals(bytesOf(actual))
  })
}
