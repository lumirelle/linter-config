// @ts-check
import { oxlint } from '@lumirelle/linter-config'

// Nested config: detection reads this package's manifest (TypeScript and Vitest, no Jest).
export default oxlint()
