import process from 'node:process'
import { lintStackExample } from './stack-harness'
import { createStackCatalog, loadStackConfig } from './stacks'

const USAGE = 'Usage: mise run play:stacks [stack] | mise run play [stack] | mise run play --all'

async function printExamples(args: string[]): Promise<void> {
  const all = args.includes('--all')
  const names = args.filter(arg => arg !== '--all')
  if (all && names.length > 0) {
    console.error(`\`--all\` takes no Stack name, got: ${names.join(' ')}`)
    process.exitCode = 1
    return
  }
  if (!all && names.length !== 1) {
    console.error(USAGE)
    process.exitCode = 1
    return
  }

  const catalog = createStackCatalog()
  const examples = all ? await catalog.list() : [await catalog.resolve(names[0]!)]
  for (const example of examples) {
    const config = await loadStackConfig(example)
    // oxlint-disable-next-line no-console
    console.log(`Stack: ${example.name}`)
    // oxlint-disable-next-line no-console
    console.log('Oxlint configuration:', config)
  }
}

async function lintExamples(args: string[]): Promise<void> {
  const names = args.filter(arg => arg !== '--all')
  if (names.length > 1 || (args.includes('--all') && names.length > 0)) {
    console.error(USAGE)
    process.exitCode = 1
    return
  }
  const catalog = createStackCatalog()
  const examples = names[0] ? [await catalog.resolve(names[0])] : await catalog.list()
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
}

async function main(args: string[]): Promise<void> {
  try {
    await (args.includes('--print')
      ? printExamples(args.filter(arg => arg !== '--print'))
      : lintExamples(args))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

void main(process.argv.slice(2))
