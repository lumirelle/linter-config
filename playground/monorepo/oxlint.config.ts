// @ts-check
import { oxlint } from '@lumirelle/linter-config'

// The root config owns the semantic option and splits the two installed runners explicitly.
// Nested package configs inherit only semantic rule selection through the factory registry.
export default oxlint({
  typeAware: true,
  jest: {
    files: ['tests/jest/**/*.test.js'],
  },
  vitest: {
    files: ['tests/vitest/**/*.test.js'],
  },
})
