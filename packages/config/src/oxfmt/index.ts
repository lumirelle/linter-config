import type { OxfmtConfig } from 'oxfmt'
import { defineConfig } from 'oxfmt'
import type { IgnorePatterns } from '../ignores'
import { resolveIgnores } from '../ignores'

// Key remapping preserves known properties alongside Oxfmt's string index signature.
export type OxfmtOptions = {
  [K in keyof OxfmtConfig as K extends 'ignorePatterns' ? never : K]: OxfmtConfig[K]
} & {
  /** Append patterns or replace the shared list with the callback result. */
  ignorePatterns?: IgnorePatterns
}

/** Creates a native Oxfmt configuration with shared formatting and file exclusions. */
export function oxfmt({ ignorePatterns, ...options }: OxfmtOptions = {}): OxfmtConfig {
  const { sortImports, ...settings } = structuredClone(options)
  return defineConfig({
    printWidth: 120,
    semi: false,
    singleQuote: true,
    experimentalOperatorPosition: 'start',
    sortTailwindcss: true,
    ...settings,
    sortImports:
      typeof sortImports === 'boolean'
        ? sortImports
        : { partitionByNewline: true, newlinesBetween: false, ...sortImports },
    ignorePatterns: resolveIgnores(ignorePatterns),
  })
}
