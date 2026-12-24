import { oxfmt } from '@lumirelle/code-style'

export default oxfmt({
  ignorePatterns: [
    '/README.md',
    'benchmark/evidence.json',
    'benchmark/fixtures/**',
    'test/fixtures/**',
    'packages/config/test/fixtures/**',
  ],
})
