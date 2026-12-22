import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export interface Diagnostic {
  file: string
  ruleId: string
  severity: string
  line: number
  column: number
}

/** A scratch directory that the caller removes once its run is done. */
export function scratchDirectory(prefix = 'lumirelle-oxlint-'): {
  directory: string
  remove: () => void
} {
  // `tmpdir()` is a symlink on macOS (`/var` -> `/private/var`); Oxlint matches its ignore
  // patterns against the canonical path, so the scratch project uses it from the start.
  const directory = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  return {
    directory,
    remove: () => {
      rmSync(directory, { recursive: true, force: true })
    },
  }
}
