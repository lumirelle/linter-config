// @ts-check
import { oxlint } from '@lumirelle/code-style'

// A React and accessibility consumer with custom React, accessibility and Jest scopes.
export default oxlint({
  jsx: {
    a11y: {
      files: ['src/**/*.tsx'],
    },
  },
  react: {
    files: ['src/**/*.tsx'],
  },
  jest: {
    files: ['src/**/*.test.tsx'],
  },
})
