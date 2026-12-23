import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    coverage: {
      exclude: ['packages/config/dist/**'],
    },
    exclude: [
      ...configDefaults.exclude,
      'packages/config/test/fixtures/**',
      'benchmark/fixtures/**',
      'test/fixtures/**',
      'playground/**',
    ],
    // Real Oxlint, semantic backend and LSP tests spawn processes and load the built Root entry,
    // which exceeds Vitest's 5-second default timeout.
    testTimeout: 20_000,
  },
})
