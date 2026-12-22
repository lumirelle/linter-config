import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { BenchmarkEvidence } from './runner'

/** Writes one JSON evidence document with stable two-space formatting and a trailing newline. */
export function writeEvidenceDocument(outputPath: string, evidence: BenchmarkEvidence): void {
  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, `${JSON.stringify(evidence, null, 2)}\n`)
}
