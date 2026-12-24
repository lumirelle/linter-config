import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { describe, expect, it } from 'vitest'
import { writeEvidenceDocument } from './evidence'
import { runBenchmark } from './runner'
import { ARM_NAMES } from './schedule'

describe('benchmark smoke run and evidence document', () => {
  it('runs all three arms with fresh and warm validation on the reduced smoke corpus', () => {
    const evidence = runBenchmark({ smoke: true })

    expect(evidence.schemaVersion).toBe(1)
    expect(evidence.mode).toBe('smoke')
    expect(evidence.scenario).toBe('default')
    expect(evidence.environment.platform).toBe(process.platform)
    expect(evidence.environment.node).toBe(process.version)
    expect(evidence.environment.oxlint).toMatch(/^\d+\.\d+\.\d+/u)
    expect(evidence.environment.backend.name).toBe('tsrs')
    expect(evidence.environment.backend.version).toMatch(/^\d+\.\d+\.\d+/u)
    expect(evidence.corpus.filesPerType).toBe(1)
    expect(evidence.corpus.fileCount).toBe(10)
    expect(evidence.corpus.bytes).toBeGreaterThan(0)
    expect(evidence.corpus.manifest).toStrictEqual({
      type: 'module',
      devDependencies: { typescript: '*', react: '*', vue: '*', vitest: '*' },
    })
    expect(evidence.commands.lint.args).toStrictEqual(['-f', 'json', 'src'])
    expect(evidence.commands.configs.default).toBeNull()
    expect(evidence.commands.configs.empty).toBe('export default {}')
    expect(evidence.commands.configs.project).toContain("from '@lumirelle/linter-config'")

    expect(evidence.repetitions.arms).toStrictEqual([...ARM_NAMES])
    expect(evidence.repetitions.fresh).toStrictEqual({
      rounds: 1,
      observationsPerArm: 1,
      newTreePerObservation: true,
    })
    expect(evidence.repetitions.warm).toStrictEqual({
      rounds: 1,
      observationsPerArm: 1,
      excludedPrimeRunsPerArm: 1,
      treeReused: true,
    })
    expect(evidence.repetitions.rotation.orders).toHaveLength(6)

    expect(evidence.rawSamples).toHaveLength(6)
    for (const sample of evidence.rawSamples) {
      expect(sample.files).toBe(10)
      expect(sample.diagnostics).toBe(0)
      expect(sample.exitStatus).toBe(0)
      expect(sample.ms).toBeGreaterThan(0)
    }
    for (const phase of ['fresh', 'warm'] as const) {
      const phaseSamples = evidence.rawSamples.filter((sample) => sample.phase === phase)
      expect(phaseSamples.map((sample) => sample.arm)).toStrictEqual([...ARM_NAMES])
      for (const arm of ARM_NAMES) {
        const stats = evidence.summary[phase].arms[arm]
        expect(stats.count).toBe(1)
        expect(stats.median).toBeGreaterThan(0)
        expect(stats.p95).toBe(stats.median)
        expect(stats.range).toBe(0)
      }
      expect(evidence.summary[phase].pairedDeltas.projectMinusDefault.count).toBe(1)
      expect(evidence.summary[phase].pairedDeltas.projectMinusEmpty.count).toBe(1)
    }
    expect(evidence.conditions.filesystem.fresh).toContain('not an OS disk-cache flush')
  })

  it('writes the JSON evidence document to the requested path', () => {
    const prefix = join(realpathSync(tmpdir()), 'bench-evidence-')
    const directory = mkdtempSync(prefix)
    const output = join(directory, 'nested', 'evidence.json')
    try {
      const evidence = runBenchmark({ smoke: true })
      writeEvidenceDocument(output, evidence)
      expect(existsSync(output)).toBe(true)
      expect(JSON.parse(readFileSync(output, 'utf8'))).toStrictEqual(evidence)
    } finally {
      rmSync(directory, { recursive: true, force: true, maxRetries: 4 })
    }
  })
})
