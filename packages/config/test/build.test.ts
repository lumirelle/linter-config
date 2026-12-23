import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))

describe('build output', () => {
  it('emits the single Root entry and its declarations', () => {
    expect(existsSync(join(dist, 'index.mjs'))).toBe(true)
    expect(existsSync(join(dist, 'index.d.mts'))).toBe(true)
  })

  it('emits no legacy or staging entries', () => {
    const files = readdirSync(dist)

    expect(files).not.toContain('eslint.mjs')
    expect(files).not.toContain('eslint.d.mts')
    expect(files).not.toContain('oxlint.mjs')
    expect(files).not.toContain('oxlint.d.mts')
    expect(files).not.toContain('native.mjs')
    expect(files).not.toContain('native.d.mts')
  })
})
