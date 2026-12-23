#!/usr/bin/env node
import { formatLabel } from './format.js'

function main(argv) {
  const name = argv[2] ?? 'world'
  process.stdout.write(`${formatLabel('output', name)}\n`)
}

main(process.argv)
