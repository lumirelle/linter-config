import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url))
export const PACKAGE_ENTRY_PATH = join(REPO_ROOT, 'packages/config/dist/index.mjs')
const resolver = createRequire(join(REPO_ROOT, 'package.json'))

export const OXLINT_BIN = join(dirname(resolver.resolve('oxlint/package.json')), 'bin', 'oxlint')
export const OXFMT_BIN = join(dirname(resolver.resolve('oxfmt/package.json')), 'bin', 'oxfmt')
