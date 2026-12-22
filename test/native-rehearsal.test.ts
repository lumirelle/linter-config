import { describe, expect, it } from 'vitest'
import { STACK_NAMES } from '../playground/stacks'
import { runRehearsal } from '../scripts/rehearsal'

describe('the native repository rehearsal', () => {
  it('lints the repository and every registered Stack through the public configuration', async () => {
    const report = await runRehearsal()

    expect(report.repository.files).toBeGreaterThan(50)
    expect(report.repository.diagnostics, report.repository.stderr).toBe(0)
    expect(report.repository.status).toBe(0)
    expect(report.stacks.map(stack => stack.name)).toEqual([...STACK_NAMES].toSorted())
    for (const stack of report.stacks) {
      expect(stack.files, stack.name).toBeGreaterThan(0)
      expect(stack.diagnostics, stack.name).toBe(0)
      expect(stack.status, stack.name).toBe(0)
    }
  })
})
