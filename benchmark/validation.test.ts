import { describe, expect, it } from 'vitest'
import { validateOxlintResult } from './validation'

const context = { arm: 'project', phase: 'fresh', round: 0, expectedFiles: 1000 }

function report(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    diagnostics: [],
    number_of_files: 1000,
    number_of_rules: 597,
    threads_count: 12,
    ...overrides,
  })
}

describe('validates Oxlint benchmark results before accepting timings', () => {
  it('accepts a clean, complete report and returns its validated counts', () => {
    expect(
      validateOxlintResult({ status: 0, stdout: `  ${report()}\n`, stderr: '' }, context),
    ).toEqual({
      files: 1000,
      diagnostics: 0,
    })
  })

  it('rejects a process launch error', () => {
    expect(() =>
      validateOxlintResult(
        { status: null, stdout: '', stderr: '', error: new Error('ETIMEDOUT') },
        context,
      ),
    ).toThrow(/fresh round 0 arm project.*process error.*ETIMEDOUT/u)
  })

  it('rejects configuration errors where no JSON report is produced', () => {
    expect(() =>
      validateOxlintResult(
        {
          status: 1,
          stdout: '',
          stderr: 'Failed to parse configuration: unexpected token',
        },
        context,
      ),
    ).toThrow(/no JSON report.*Failed to parse configuration/u)
  })

  it('rejects malformed JSON', () => {
    expect(() =>
      validateOxlintResult({ status: 0, stdout: '{not json', stderr: '' }, context),
    ).toThrow(/invalid JSON report/u)
  })

  it('rejects a report without the required fields', () => {
    expect(() =>
      validateOxlintResult({ status: 0, stdout: '{"diagnostics":[]}', stderr: '' }, context),
    ).toThrow(/malformed report/u)
  })

  it('rejects a nonzero exit status even when the report looks clean', () => {
    expect(() =>
      validateOxlintResult({ status: 2, stdout: report(), stderr: 'boom' }, context),
    ).toThrow(/exited with status 2/u)
  })

  it('rejects a wrong file count', () => {
    expect(() =>
      validateOxlintResult(
        { status: 0, stdout: report({ number_of_files: 999 }), stderr: '' },
        context,
      ),
    ).toThrow(/expected 1000 files.*examined 999/u)
  })

  it('rejects any diagnostic even with exit status 0', () => {
    expect(() =>
      validateOxlintResult(
        {
          status: 0,
          stdout: report({
            diagnostics: [
              {
                code: 'eslint(no-debugger)',
                message: 'Unexpected debugger statement',
                filename: 'src/0-totals.js',
              },
            ],
          }),
          stderr: '',
        },
        context,
      ),
    ).toThrow(/expected zero diagnostics.*Unexpected debugger statement/u)
  })
})
