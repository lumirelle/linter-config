// Staged native configuration used by the repository rehearsal before the public cutover in #76.
// It loads the built internal staging entry so public package exports stay unchanged.
// oxlint-disable-next-line antfu/no-import-dist
import oxlint from './packages/config/dist/native.mjs'

export default oxlint({
  typeAware: true,
  typeCheck: true,
  ignores: [
    'packages/config/test/fixtures/**',
    'playground/*/*/src/**',
    'playground/*/*/app/**',
    'playground/*/*/packages/*/src/**',
    'playground/*/*/nuxt.config.ts',
    // Stack examples use their own configurations and detection.
    'playground/*/src/**',
    'playground/*/app/**',
    'playground/*/packages/*/src/**',
  ],
})
