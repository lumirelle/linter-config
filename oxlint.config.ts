// @ts-check
import oxlint from '@lumirelle/linter-config'

export default oxlint({
  typeAware: true,
  typeCheck: true,
  ignores: [
    'packages/config/test/fixtures/**',
    'test/fixtures/**',
    'playground/*/*/src/**',
    'playground/*/*/app/**',
    'playground/*/*/packages/*/src/**',
    'playground/*/*/nuxt.config.ts',
    // Stack examples use their own configurations and detection.
    'playground/*/src/**',
    'playground/*/app/**',
    'playground/*/tests/**',
    'playground/*/packages/*/src/**',
  ],
  overrides: {
    javascript: {
      'no-await-in-loop': 'off',
      'prefer-named-capture-group': 'off',
      'unicorn/max-nested-calls': 'off',
    },
    typescript: {
      'no-await-in-loop': 'off',
      'prefer-named-capture-group': 'off',
      'typescript/explicit-function-return-type': 'off',
      'typescript/no-unnecessary-condition': 'off',
      'typescript/no-unsafe-type-assertion': 'off',
      'typescript/require-await': 'off',
      'typescript/strict-boolean-expressions': 'off',
      'unicorn/max-nested-calls': 'off',
    },
  },
  vitest: {
    overrides: {
      'vitest/expect-expect': 'off',
      'vitest/no-conditional-expect': 'off',
      'vitest/no-conditional-in-test': 'off',
      'vitest/padding-around-all': 'off',
      'vitest/prefer-expect-assertions': 'off',
      'vitest/prefer-expect-resolves': 'off',
      'vitest/prefer-expect-type-of': 'off',
      'vitest/prefer-strict-equal': 'off',
      'vitest/require-hook': 'off',
      'vitest/require-top-level-describe': 'off',
      'vitest/valid-expect': 'off',
    },
  },
})
