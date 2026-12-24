// @ts-check
import { oxlint } from '@lumirelle/linter-config'

// Vue, TypeScript and Vitest are detected from this example's manifest. The Vue option narrows
// Vue-specific checks, script-setup globals and typed checks while the language baselines remain
// active for every component path.
export default oxlint(
  {
    vue: {
      files: ['src/App.vue', 'src/components/**/*.vue', 'src/legacy/**/*.vue'],
    },
  },
  // A mixed TypeScript project retires no-undef for every physical .vue path. Restore it for this
  // known JavaScript-only component directory.
  {
    files: ['src/legacy/**/*.vue'],
    rules: { 'no-undef': 'error' },
  },
)
