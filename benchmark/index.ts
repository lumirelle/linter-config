import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { writeEvidenceDocument } from './evidence'
import { runBenchmark } from './runner'
import type { BenchmarkEvidence } from './runner'
import { ARM_NAMES } from './schedule'

const USAGE = `Usage: mise run benchmark [--smoke] [--output <path>]

Options:
  -s, --smoke          Run the quick reduced-corpus validation instead of the full benchmark.
  -o, --output <path>  Write the JSON evidence document to this path.
  -h, --help           Show this help.

The full task writes JSON evidence to benchmark/evidence.json by default. Smoke runs only write a
document when --output is given.
`

interface CliOptions {
  smoke: boolean
  output?: string
  help?: boolean
}

function parseArgs(args: readonly string[]): CliOptions {
  const options: CliOptions = { smoke: false }
  for (let index = 0; index < args.length; index++) {
    const argument = args[index]!
    if (argument === '--smoke' || argument === '-s') {
      options.smoke = true
    } else if (argument === '--output' || argument === '-o') {
      const value = args[++index]
      if (!value) {
        throw new Error(`--output requires a path.\n${USAGE}`)
      }
      options.output = value
    } else if (argument.startsWith('--output=')) {
      const value = argument.slice('--output='.length)
      if (!value) {
        throw new Error(`--output requires a path.\n${USAGE}`)
      }
      options.output = value
    } else if (argument === '--help' || argument === '-h') {
      options.help = true
    } else {
      throw new Error(`Unknown argument "${argument}".\n${USAGE}`)
    }
  }
  return options
}

function printSummary(evidence: BenchmarkEvidence, outputPath: string | undefined): void {
  process.stdout.write(
    `Oxlint benchmark (${evidence.mode}, ${evidence.scenario} scenario, ${evidence.corpus.fileCount} files, ${evidence.corpus.bytes} bytes)\n`,
  )
  for (const phase of ['fresh', 'warm'] as const) {
    const summary = evidence.summary[phase]
    process.stdout.write(`${phase}:\n`)
    for (const arm of ARM_NAMES) {
      const stats = summary.arms[arm]
      process.stdout.write(
        `  ${arm}: median ${stats.median.toFixed(1)} ms, p95 ${stats.p95.toFixed(1)} ms, range ${stats.min.toFixed(1)}-${stats.max.toFixed(1)} ms (${stats.count} samples)\n`,
      )
    }
    for (const [label, stats] of Object.entries(summary.pairedDeltas)) {
      process.stdout.write(
        `  ${label}: median ${stats.median.toFixed(1)} ms, p95 ${stats.p95.toFixed(1)} ms, range ${stats.min.toFixed(1)}-${stats.max.toFixed(1)} ms (${stats.count} samples)\n`,
      )
    }
  }
  if (outputPath) {
    process.stdout.write(`Wrote evidence to ${outputPath}\n`)
  }
}

function main(args: readonly string[]): void {
  const options = parseArgs(args)
  if (options.help) {
    process.stdout.write(USAGE)
    return
  }
  const evidence = runBenchmark({ smoke: options.smoke })
  const defaultOutput = fileURLToPath(new URL('evidence.json', import.meta.url))
  const outputPath = options.output ?? (options.smoke ? undefined : defaultOutput)
  if (outputPath) {
    writeEvidenceDocument(outputPath, evidence)
  }
  printSummary(evidence, outputPath)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
}
