// @ts-check
import { oxlint } from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
  typeCheck: true,
  ignores: [
    'packages/config/test/fixtures/**',
    'test/fixtures/**',
    // Each playground project is an independent demo with its own root configuration and manifest;
    // these sources validate complete configuration behavior instead of the repository root config.
    'playground/*/*/src/**',
    'playground/*/src/**',
    'playground/*/app/**',
    'playground/*/tests/**',
    'playground/*/packages/*/src/**',
  ],
})
