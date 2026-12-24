// @ts-check
import { oxlint } from '@lumirelle/linter-config'

// Semantic rules stay opt-in through the root-only option; tsrs supplies the backend.
export default oxlint({
  typeAware: true,
})
