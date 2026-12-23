import process from 'node:process'
import { lintStackExample } from './stack-harness'
import { createStackCatalog } from './stacks'

const USAGE = 'Usage: mise run play:stacks [stack]'

async function main(args: string[]): Promise<void> {
  try {
    if (args.length > 1) {
      console.error(USAGE)
      process.exitCode = 1
      return
    }
    const catalog = createStackCatalog()
    const examples = args[0] ? [await catalog.resolve(args[0])] : await catalog.list()
    let failed = false
    for (const example of examples) {
      const result = lintStackExample(example)
      const clean = result.status === 0 && result.diagnostics.length === 0
      // oxlint-disable-next-line no-console
      console.log(
        `${clean ? 'clean' : 'failed'} ${example.name}: ${result.files} file(s), ${result.diagnostics.length} diagnostic(s)`,
      )
      for (const diagnostic of result.diagnostics) {
        // oxlint-disable-next-line no-console
        console.log(
          `  ${diagnostic.file}:${diagnostic.line}:${diagnostic.column} ${diagnostic.ruleId} (${diagnostic.severity})`,
        )
      }
      failed ||= !clean
    }
    process.exitCode = failed ? 1 : 0
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

void main(process.argv.slice(2))
