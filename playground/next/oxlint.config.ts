// @ts-check
import { oxlint } from '@lumirelle/linter-config'

// A Next.js App Router consumer with custom React and Next.js scopes.
export default oxlint({
  react: {
    files: ['app/**/*.tsx'],
  },
  nextjs: {
    files: ['app/**/*.{ts,tsx}'],
  },
})
