import { oxlint } from '@lumirelle/linter-config'

export default oxlint({
  jest: {
    files: ['tests/jest/**/*.test.js'],
  },
  vitest: {
    files: ['tests/vitest/**/*.test.js'],
  },
})
