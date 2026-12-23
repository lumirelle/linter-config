import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import {
  CORPUS_BYTES,
  CORPUS_FILE_COUNT,
  CORPUS_FILES_PER_TYPE,
  CORPUS_MANIFEST,
  createCorpus,
} from './corpus'

describe('the deterministic benchmark corpus', () => {
  it('generates the full 1,000-file, 699,043-byte fixture deterministically', () => {
    const first = createCorpus()
    const second = createCorpus()

    expect(first.size).toBe(CORPUS_FILE_COUNT)
    expect(CORPUS_FILES_PER_TYPE).toBe(100)
    expect([...first.values()].reduce((bytes, text) => bytes + Buffer.byteLength(text), 0)).toBe(
      CORPUS_BYTES,
    )
    expect([...second.entries()]).toEqual([...first.entries()])
  })

  it('includes 100 files of every required kind', () => {
    const names = [...createCorpus().keys()]
    const kinds = [
      /^\d+-totals\.js$/u,
      /^\d+-totals\.ts$/u,
      /^\d+-totals\.mts$/u,
      /^\d+-limits\.cjs$/u,
      /^\d+-label\.jsx$/u,
      /^\d+-card\.tsx$/u,
      /^\d+-panel\.vue$/u,
      /^\d+-badge\.svelte$/u,
      /^\d+-page\.astro$/u,
      /^\d+-totals\.test\.ts$/u,
    ]

    for (const kind of kinds) {
      expect(names.filter(name => kind.test(name))).toHaveLength(100)
    }
  })

  it('uses a mock manifest that activates TypeScript, React, Vue and Vitest', () => {
    expect(CORPUS_MANIFEST).toEqual({
      type: 'module',
      devDependencies: {
        typescript: '*',
        react: '*',
        vue: '*',
        vitest: '*',
      },
    })
  })

  it('keeps the source content representative and newline-terminated', () => {
    const corpus = createCorpus(1)

    expect(corpus.get('0-totals.ts')).toContain(
      'export function price0(amount: number, tax: number)',
    )
    expect(corpus.get('0-limits.cjs')).toBe('module.exports = { min: 0, max: 100 }\n')
    expect(corpus.get('0-card.tsx')).toContain('React.JSX.Element')
    expect(corpus.get('0-panel.vue')).toContain('<script setup lang="ts">')
    expect(corpus.get('0-totals.test.ts')).toContain("from 'vitest'")
    for (const text of corpus.values()) {
      expect(text.endsWith('\n')).toBe(true)
    }
  })
})
