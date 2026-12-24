import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createStackCatalog, STACK_NAMES } from '../../playground/stacks'

const created: string[] = []

function scratchPlayground(): string {
  const directory = mkdtempSync(join(tmpdir(), 'lumirelle-playground-stacks-'))
  created.push(directory)
  return directory
}

function writeStack(root: string, name: string, manifest: Record<string, unknown> = {}): string {
  const directory = join(root, name)
  mkdirSync(directory, { recursive: true })
  writeFileSync(
    join(directory, 'package.json'),
    JSON.stringify({ name: `@lumirelle/example-${name}`, private: true, ...manifest }, null, 2),
  )
  writeFileSync(join(directory, 'oxlint.config.ts'), 'export default { rules: {} }\n')
  return directory
}

describe('the shared Stack catalog', () => {
  afterEach(() => {
    for (const directory of created.splice(0)) {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('registers every stack directory with a direct manifest', async () => {
    const root = scratchPlayground()
    writeStack(root, 'typescript')
    writeStack(root, 'javascript')
    writeStack(root, 'vue')
    // Nested directories without a direct manifest and plain directories are not Stack examples.
    mkdirSync(join(root, 'nested', 'ts'), { recursive: true })
    writeFileSync(join(root, 'nested', 'ts', 'package.json'), '{"name":"nested"}')
    mkdirSync(join(root, 'notes'))

    const catalog = createStackCatalog(root)
    const examples = await catalog.list()

    expect(examples.map((example) => example.name)).toStrictEqual(['javascript', 'typescript', 'vue'])
    expect(examples.map((example) => example.directory)).toStrictEqual([
      join(root, 'javascript'),
      join(root, 'typescript'),
      join(root, 'vue'),
    ])
    expect(examples.every((example) => example.configPath.endsWith('oxlint.config.ts'))).toBe(true)
    expect(examples.map((example) => example.manifest.name)).toStrictEqual([
      '@lumirelle/example-javascript',
      '@lumirelle/example-typescript',
      '@lumirelle/example-vue',
    ])
  })

  it('exposes the nine supported stack names in sorted order', () => {
    expect([...STACK_NAMES].toSorted()).toStrictEqual([
      'astro',
      'javascript',
      'monorepo',
      'next',
      'node',
      'react',
      'svelte',
      'typescript',
      'vue',
    ])
  })

  it('discovers exactly the nine supported Stack examples in the repository', async () => {
    const examples = await createStackCatalog().list()

    expect(examples.map((example) => example.name)).toStrictEqual([...STACK_NAMES].toSorted())
  })

  it('resolves a registered stack and rejects an unknown name with the registered names', async () => {
    const root = scratchPlayground()
    writeStack(root, 'react')
    writeStack(root, 'node')
    const catalog = createStackCatalog(root)

    const react = await catalog.resolve('react')
    expect(react.name).toBe('react')
    await expect(catalog.resolve('unknown')).rejects.toThrow(
      'Unknown example stack "unknown". Registered stacks: node, react',
    )
  })

  it('throws for a malformed manifest instead of silently skipping registration', async () => {
    const root = scratchPlayground()
    const directory = writeStack(root, 'astro')
    writeFileSync(join(directory, 'package.json'), '{ invalid')

    await expect(createStackCatalog(root).list()).rejects.toThrow(/astro/)
  })
})
