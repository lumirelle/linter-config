import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DOCS = join(ROOT, 'docs')

function read(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8')
}

/** Markdown prose with line wrapping collapsed so a required sentence stays readable. */
function prose(markdown: string): string {
  return markdown.replaceAll(/\s+/gu, ' ').trim()
}

/** One Markdown link target, written as `[text](target)` or a reference definition. */
const INLINE_LINK = /\]\((?<target>[^)\s]+)(?:\s+"[^"]*")?\)/g
const REFERENCE_LINK = /^\[[^\]]+\]:\s+(?<target>\S+)/gm

/**
 * The link targets in one Markdown file, in order.
 *
 * Fenced code blocks are skipped because a snippet may show link syntax without pointing anywhere.
 */
function linkTargets(markdown: string): string[] {
  const targets: string[] = []
  let fenced = false
  for (const line of markdown.split('\n')) {
    const trimmed = line.trimStart()
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      fenced = !fenced
      continue
    }
    if (fenced) {
      continue
    }
    for (const match of line.matchAll(INLINE_LINK)) {
      targets.push(match.groups!.target!)
    }
    for (const match of line.matchAll(REFERENCE_LINK)) {
      targets.push(match.groups!.target!)
    }
  }
  return targets
}

/** Every Markdown file under `directory`, skipping install artifacts and build output. */
function markdownFiles(directory: string): string[] {
  const entries = readdirSync(directory, { recursive: true, withFileTypes: true })
  return entries
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => join(entry.parentPath, entry.name))
    .filter(path => {
      const segments = path.split(sep)
      return (
        !segments.includes('node_modules')
        && !segments.includes('cache')
        && !segments.includes('dist')
      )
    })
    .toSorted()
}

const GITHUB_BLOB = /^https:\/\/github\.com\/lumirelle\/linter-config\/blob\/main\/(?<path>[^?#]+)/u
const EXTERNAL_SCHEME = /^[a-z][a-z\d+.-]*:/iu

/**
 * The filesystem path a target promises, or nothing for external links and anchors.
 *
 * A `/guide/...` target is a VitePress route under `docs/`; a GitHub blob link is a repository
 * path. Relative targets resolve from the Markdown file that wrote them.
 */
function promisedPath(file: string, target: string): string | undefined {
  if (target.startsWith('#')) {
    return undefined
  }
  const github = GITHUB_BLOB.exec(target)
  if (github) {
    return join(ROOT, decodeURIComponent(github.groups!.path!))
  }
  if (EXTERNAL_SCHEME.test(target)) {
    return undefined
  }
  const [path] = target.split(/[?#]/u)
  if (!path) {
    return undefined
  }
  if (path.startsWith('/')) {
    const route = path.replace(/^\/+/u, '')
    if (route === '' || route.endsWith('/')) {
      return join(DOCS, route, 'index.md')
    }
    return existsSync(join(DOCS, `${route}.md`))
      ? join(DOCS, `${route}.md`)
      : join(DOCS, route, 'index.md')
  }
  return resolve(dirname(file), path)
}

describe('the public documentation contract', () => {
  it('leads the shared README with Oxlint and Oxfmt pairing and the alpha warning', () => {
    const readme = read('packages/config/README.md')
    const caution =
      '> [!CAUTION]\n> This major version is still in alpha testing. Its API and default rules may change.'
    const cautionIndex = readme.indexOf(caution)
    const installIndex = readme.indexOf('## Install')

    expect(readme).toMatch(/Oxlint configuration, designed for use with Oxfmt/u)
    expect(cautionIndex).toBeGreaterThan(-1)
    expect(installIndex).toBeGreaterThan(cautionIndex)
    expect(readme).toMatch(/optional ESLint extension may be considered after this major release/u)
    expect(readme).toMatch(/neither shipped nor required for this version/u)

    expect(prose(readme)).toContain('For nested configs, use this package in the root config')
    expect(prose(readme)).toContain('The factory records this setting on `globalThis`')
    expect(prose(readme)).toContain('compatible registry protocol and a shared JavaScript context')
    expect(readme).toContain(
      'https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect',
    )
    for (const page of ['configuration', 'type-aware', 'components', 'usage', 'migration']) {
      expect(readme).toContain(`docs/guide/${page}.md`)
    }

    const indexEntry = spawnSync('git', ['ls-files', '-s', 'README.md'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    expect(indexEntry.stdout).toMatch(/^120000 /u)
    const blob = spawnSync('git', ['show', ':README.md'], { cwd: ROOT, encoding: 'utf8' })
    expect(blob.stdout.trim()).toBe('packages/config/README.md')
  })

  it('publishes guide pages for configuration, type-aware linting, components, usage and migration', () => {
    for (const page of [
      'index',
      'configuration',
      'type-aware',
      'components',
      'usage',
      'migration',
    ]) {
      expect(existsSync(join(DOCS, 'guide', `${page}.md`)), page).toBe(true)
    }

    const site = read('docs/.vitepress/config.ts')
    for (const route of [
      '/guide/',
      '/guide/configuration',
      '/guide/type-aware',
      '/guide/components',
      '/guide/usage',
      '/guide/migration',
    ]) {
      expect(site, route).toContain(`'${route}'`)
    }

    const configuration = read('docs/guide/configuration.md')
    for (const section of [
      'Installation',
      'Root Entry and Factory',
      'Activation and Detection',
      'Explicit Toggles',
      'Scopes and File Replacement',
      'Ignores',
      'Override Precedence',
      'Composition',
    ]) {
      expect(configuration, section).toMatch(new RegExp(`^## ${section}$`, 'mu'))
    }
    expect(configuration).toContain('oxlint >=1.98.0')
    expect(configuration).toContain('replaces the default scope')
    expect(configuration).toContain('@antfu/eslint-config')
    expect(configuration).toContain('Composer')
    expect(prose(configuration)).toContain(
      'For nested configs, use this package in the root config and set `typeAware` on the factory.',
    )
    expect(prose(configuration)).toContain(
      'compatible registry protocol and a shared JavaScript context',
    )
    expect(configuration).toContain(
      'https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect',
    )

    const typeAware = read('docs/guide/type-aware.md')
    for (const section of [
      'Root Options',
      'Rule Selection',
      'Backend Selection',
      'Nested Configs and the Shared Registry',
      'Known Limits',
    ]) {
      expect(typeAware, section).toMatch(new RegExp(`^## ${section}$`, 'mu'))
    }
    expect(prose(typeAware)).toContain(
      'For nested configs, use this package in the root config and set `typeAware` on the factory.',
    )
    expect(prose(typeAware)).toContain('globalThis')
    expect(prose(typeAware)).toContain(
      'compatible registry protocol and a shared JavaScript context',
    )
    expect(typeAware).toContain(
      'https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect',
    )
    for (const limit of ['Native roots', 'Isolated contexts', 'Protocol mismatch', 'Wrappers']) {
      expect(typeAware, limit).toContain(limit)
    }

    const components = read('docs/guide/components.md')
    for (const concept of [
      'Vue',
      'Svelte',
      'Astro',
      'physical',
      '`no-undef`',
      'frontmatter',
      'script-setup',
    ]) {
      expect(components, concept).toContain(concept)
    }

    const usage = read('docs/guide/usage.md')
    for (const concept of ['--type-aware', '--type-check', '-c', 'child', 'editor']) {
      expect(usage.toLowerCase(), concept).toContain(concept)
    }

    const migration = read('docs/guide/migration.md')
    for (const section of [
      'Dependency Changes',
      'Root Entry Imports',
      'Removing Shared Configuration',
      'Option and Flag Mapping',
      'Legacy Module and Rule ID Mapping',
      'Overrides and Composition',
      'Ignores and Native Git Discovery',
      'Type-Aware Linting and Backends',
      'CLI, Child Invocation, and Editors',
      'Known Limits and Component Paths',
      'Oxfmt Pairing',
      'Stack Examples',
    ]) {
      expect(migration, section).toMatch(new RegExp(`^## ${section}$`, 'mu'))
    }
    const migrationText = migration.toLowerCase()
    for (const concept of [
      '@lumirelle/linter-config',
      'oxlint >=1.98.0',
      'tsrs',
      'oxlint-tsgolint',
      'linter.config.ts',
      'options.ts',
      "type: 'lib'",
      'oxlint.typeaware',
      './eslint',
      './oxlint',
      'composer',
      'ignores',
      '.gitignore',
      'oxfmt',
      'typeaware',
      'typecheck',
      'root-config-only',
      '--type-aware',
      '--type-check',
      '-c',
      'child',
      '--lsp',
      'project references',
      'declaration',
      'no-undef',
      'svelte',
      'astro',
      'vue',
      'no compatibility layer',
      'codemod',
    ]) {
      expect(migrationText, concept).toContain(concept)
    }
    for (const stack of [
      'astro',
      'javascript',
      'monorepo',
      'next',
      'node',
      'react',
      'svelte',
      'typescript',
      'vue',
    ]) {
      expect(migration, stack).toContain(`playground/${stack}/README.md`)
    }
  })

  it('keeps the glossary, package metadata and contributor guidance on the native architecture', () => {
    const glossary = read('GLOSSARY.md')
    for (const term of [
      'Root entry',
      'Factory',
      'Named block',
      'Target',
      'Composer',
      'Detection',
      'Inventory',
      'Ignore list',
      'Semantic linting',
      'Root registry',
      'Stack',
    ]) {
      expect(glossary, term).toContain(`**${term}**:`)
    }
    expect(glossary).not.toContain('**Flavor**:')

    const manifest = JSON.parse(read('packages/config/package.json')) as {
      description?: string
      keywords?: string[]
    }
    expect(manifest.description).toMatch(/Oxlint configuration, designed for use with Oxfmt/u)
    expect(manifest.keywords).toEqual(expect.arrayContaining(['oxlint', 'oxlint-config', 'oxfmt']))

    const agents = read('AGENTS.md')
    expect(agents).toContain('mise run build')
    expect(agents).toContain('docs/guide/')
    expect(agents).not.toContain('docs/adr/000')

    const domain = read('docs/agents/domain.md')
    expect(domain).not.toMatch(
      /0001-source-and-composers|0008-option-types-at-the-root-entry|source-schema/u,
    )
  })

  it('links only to existing internal and repository paths without stale legacy references', () => {
    const activeFiles = [
      'packages/config/README.md',
      'GLOSSARY.md',
      'AGENTS.md',
      ...markdownFiles(DOCS).map(file => relative(ROOT, file).replaceAll('\\', '/')),
    ].filter((file, index, files) => files.indexOf(file) === index)
    expect(activeFiles).toContain('docs/guide/migration.md')

    const broken: string[] = []
    let checked = 0
    for (const file of activeFiles) {
      for (const target of linkTargets(read(file))) {
        const path = promisedPath(join(ROOT, file), target)
        if (!path) {
          continue
        }
        checked++
        if (!existsSync(path)) {
          broken.push(`${file} -> ${target}`)
        }
      }
    }
    expect(broken, 'relative, route and repository links that do not resolve').toEqual([])
    expect(checked).toBeGreaterThanOrEqual(20)

    const stale =
      /upstream\/|docs\/adr\/000\d|docs\/design\/source-schema|@lumirelle\/linter-config\/(?:eslint|oxlint)|linter\.config\.ts|eslint\.config\.js|Plugin Bundles?|Source schema|Bridge|Flavor|\bUpstream\b/iu
    const staleReferences: string[] = []
    // The migration guide intentionally names retired concepts as history; current guides stay clean.
    for (const file of activeFiles.filter(path => !path.endsWith('guide/migration.md'))) {
      for (const match of read(file).matchAll(new RegExp(stale.source, 'giu'))) {
        staleReferences.push(`${file}: ${match[0]}`)
      }
    }
    expect(staleReferences, 'stale references in active documentation').toEqual([])
  })
})
