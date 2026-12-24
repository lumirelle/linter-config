export type IgnorePatterns = string[] | ((originals: string[]) => string[])

/**
 * Local default global ignores adapted from `@antfu/eslint-config` v9.5.1 `GLOB_EXCLUDE`.
 * Source: https://github.com/antfu/eslint-config/blob/v9.5.1/src/globs.ts
 */
const DEFAULT_IGNORES: readonly string[] = [
  '**/node_modules',
  '**/dist',
  '**/package-lock.json',
  '**/yarn.lock',
  '**/pnpm-lock.yaml',
  '**/bun.lockb',

  '**/output',
  '**/coverage',
  '**/temp',
  '**/.temp',
  '**/tmp',
  '**/.tmp',
  '**/.history',
  '**/.vitepress/cache',
  '**/.nuxt',
  '**/.next',
  '**/.svelte-kit',
  '**/.vercel',
  '**/.changeset',
  '**/.idea',
  '**/.cache',
  '**/.output',
  '**/.vite-inspect',
  '**/.yarn',

  '**/CHANGELOG*.md',
  '**/LICENSE*',
  '**/*.min.*',
  '**/__snapshots__',

  // Tool temp files
  '**/vite.config.*.timestamp-*',
  '**/auto-import.d.ts',
  '**/auto-imports.d.ts',
  '**/components.d.ts',

  // AI
  '**/.context',
  '**/.claude',
  '**/.agents',
  '**/.*/skills',
]

/** Extends the default ignores with an array, or replaces them with a callback result. */
export function resolveIgnores(ignores?: IgnorePatterns): string[] {
  const originals = [...DEFAULT_IGNORES]
  if (typeof ignores === 'function') {
    return [...ignores(originals)]
  }
  return [...originals, ...(ignores ?? [])]
}
