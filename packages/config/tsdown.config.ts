import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    eslint: 'src/eslint.ts',
    oxlint: 'src/oxlint.ts',
    // Internal staging entry for the native factory and Composer; not a package export yet.
    native: 'src/native/index.ts',
  },
  format: 'esm',
  dts: true,
  clean: true,
})
