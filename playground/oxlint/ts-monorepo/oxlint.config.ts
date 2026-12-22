// @ts-check
import oxlint from '@lumirelle/linter-config'

// An example consumer of the public native factory.
export default oxlint({
  typeAware: true,
  typescript: {
    overrides: {
      'typescript/no-unsafe-assignment': 'off',
    },
  },
})
