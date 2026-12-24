// @ts-check
import { oxlint } from '@lumirelle/linter-config'

// Nested config: detection reads this package's manifest (TypeScript and Jest, no Vitest).
export default oxlint()
