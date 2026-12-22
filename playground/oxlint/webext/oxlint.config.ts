// @ts-check
import oxlint from '@lumirelle/linter-config'

// An example consumer of the public native factory.
export default oxlint({
  ignores: ['dist/**', 'extension/**', '.output/**'],
})
