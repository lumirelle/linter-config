import { oxfmt } from '@lumirelle/linter-config'

export default oxfmt({
  ignorePatterns: [
    '/README.md',
    'benchmark/evidence.json',
    'benchmark/fixtures/**',
    'test/fixtures/**',
    'packages/config/test/fixtures/**',
  ],
})
