/** Number of files generated for each of the ten corpus kinds in a full run. */
export const CORPUS_FILES_PER_TYPE = 100

/** Total source files in the full fixture. */
export const CORPUS_FILE_COUNT = CORPUS_FILES_PER_TYPE * 10

/** Exact UTF-8 byte size of the full source corpus. */
export const CORPUS_BYTES = 699_043

/** Human-readable corpus kinds recorded in the evidence document. */
export const CORPUS_KINDS = [
  'JavaScript (.js)',
  'TypeScript (.ts)',
  'TypeScript module (.mts)',
  'CommonJS (.cjs)',
  'JSX (.jsx)',
  'TSX (.tsx)',
  'Vue single-file component (.vue)',
  'Svelte component (.svelte)',
  'Astro page (.astro)',
  'Vitest TypeScript test (.test.ts)',
] as const

/**
 * Mock manifest shared by every fixture.
 *
 * The dependencies activate the TypeScript, React, Vue and Vitest configuration targets without
 * installing or building any framework.
 */
export const CORPUS_MANIFEST = {
  type: 'module',
  devDependencies: {
    typescript: '*',
    react: '*',
    vue: '*',
    vitest: '*',
  },
} as const

/**
 * Creates the deterministic source corpus keyed by file basename inside `src/`.
 *
 * `filesPerType` defaults to 100 (1,000 files); smoke runs use one file per kind.
 */
export function createCorpus(filesPerType: number = CORPUS_FILES_PER_TYPE): Map<string, string> {
  const sources = new Map<string, string>()
  for (let i = 0; i < filesPerType; i++) {
    const add = (name: string, text: string): void => {
      sources.set(`${i}-${name}`, `${text}\n`)
    }
    for (const extension of ['js', 'ts', 'mts']) {
      const type = extension === 'js' ? '' : ': number'
      add(
        `totals.${extension}`,
        Array.from(
          { length: 12 },
          (_, j) => `export function price${j}(amount${type}, tax${type})${type} {
  const subtotal = Math.max(0, amount) + ${i + j}
  const total = subtotal * (1 + tax)
  return Math.round(total * 100) / 100
}`,
        ).join('\n'),
      )
    }
    add('limits.cjs', `module.exports = { min: ${i}, max: ${i + 100} }`)
    add('label.jsx', `export function Label() { return <span>Item ${i}</span> }`)
    add(
      'card.tsx',
      `export function Card({ title }: { title: string }): React.JSX.Element { return <article><h2>{title}</h2><p>Item ${i}</p></article> }`,
    )
    add(
      'panel.vue',
      `<script setup lang="ts">\nconst title = 'Item ${i}'\n</script>\n<template><p>{{ title }}</p></template>`,
    )
    add('badge.svelte', `<script lang="ts">\nconst title = 'Item ${i}'\n</script>\n<p>{title}</p>`)
    add('page.astro', `---\nconst title = 'Item ${i}'\n---\n<p>{title}</p>`)
    add(
      'totals.test.ts',
      `import { describe, expect, it } from 'vitest'
import { price0 } from './${i}-totals.ts'

describe('totals', () => {
  it('subtotal ${i}', () => {
    expect.assertions(1)
    expect(price0(0, 0)).toBe(${i})
  })
})`,
    )
  }
  return sources
}
