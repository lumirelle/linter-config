import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    exclude: [
      ...configDefaults.exclude,
      'packages/config/test/fixtures/**',
      'benchmark/fixtures/**',
      'test/fixtures/**',
      'playground/**',
    ],
    // Real Oxlint and type-aware backend checks spawn processes and load the built Root entry.
    testTimeout: 20_000,
  },
})
