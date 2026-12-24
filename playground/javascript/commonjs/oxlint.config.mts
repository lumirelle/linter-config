// @ts-check
import { oxlint } from '@lumirelle/linter-config'

// The nearest manifest declares CommonJS, so ambiguous `.js` files use CommonJS module rules.
export default oxlint()
