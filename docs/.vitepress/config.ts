import type { DefaultTheme } from 'vitepress'
import { fileURLToPath } from 'node:url'
import { transformerTwoslash } from '@shikijs/vitepress-twoslash'
import UnoCSS from 'unocss/vite'
import Components from 'unplugin-vue-components/vite'
import { defineConfig } from 'vitepress'
import {
  groupIconMdPlugin,
  groupIconVitePlugin as GroupIconVitePlugin,
} from 'vitepress-plugin-group-icons'
import { version } from '../../package.json'

const GUIDE: DefaultTheme.NavItemWithLink[] & DefaultTheme.SidebarItem[] = [
  {
    text: 'Overview',
    link: '/guide/',
  },
  {
    text: 'Configuration',
    link: '/guide/configuration',
  },
  {
    text: 'Type-Aware Linting',
    link: '/guide/type-aware',
  },
  {
    text: 'Components',
    link: '/guide/components',
  },
  {
    text: 'CLI and Editors',
    link: '/guide/usage',
  },
  {
    text: 'Migration',
    link: '/guide/migration',
  },
]

const REFERENCE: DefaultTheme.NavItemWithLink[] & DefaultTheme.SidebarItem[] = [
  {
    text: 'README',
    link: 'https://github.com/lumirelle/linter-config#readme',
  },
  {
    text: 'Glossary',
    link: 'https://github.com/lumirelle/linter-config/blob/main/GLOSSARY.md',
  },
]

const VERSIONS: (DefaultTheme.NavItemWithLink | DefaultTheme.NavItemChildren)[] = [
  { text: `v${version} (current)`, link: '/' },
  { text: `Release Notes`, link: 'https://github.com/lumirelle/linter-config/releases' },
  {
    text: `Contributing`,
    link: 'https://github.com/lumirelle/linter-config/blob/main/AGENTS.md',
  },
]

export default defineConfig({
  title: '@lumirelle/linter-config',
  description: 'Oxlint configuration designed for use with Oxfmt.',
  head: [
    ['meta', { name: 'author', content: 'Lumirelle' }],
    [
      'meta',
      { name: 'viewport', content: 'width=device-width, initial-scale=1.0, viewport-fit=cover' },
    ],
  ],

  themeConfig: {
    nav: [
      { text: 'Guide', items: GUIDE },
      { text: 'Reference', items: REFERENCE },
      { text: `v${version}`, items: VERSIONS },
    ],
    sidebar: {
      '/guide/': [
        { text: 'Guide', items: GUIDE },
        { text: 'Reference', items: REFERENCE },
      ],
      '/': [
        { text: 'Guide', items: GUIDE },
        { text: 'Reference', items: REFERENCE },
      ],
    },
    editLink: {
      pattern: 'https://github.com/lumirelle/linter-config/edit/main/docs/:path',
      text: 'Suggest changes to this page',
    },
    search: {
      provider: 'local',
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/lumirelle/linter-config' }],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2025-PRESENT Lumirelle.',
    },
  },

  cleanUrls: true,

  vite: {
    resolve: {
      tsconfigPaths: true,
    },
    plugins: [
      Components({
        dirs: [fileURLToPath(new URL('components', import.meta.url))],
        dts: fileURLToPath(new URL('../components.d.ts', import.meta.url)),
        include: [/\.vue$/, /\.vue\?vue/, /\.md$/],
        extensions: ['vue', 'md'],
      }),
      UnoCSS(fileURLToPath(new URL('uno.config.ts', import.meta.url))),
      GroupIconVitePlugin(),
    ],
  },

  markdown: {
    theme: {
      light: 'vitesse-light',
      dark: 'vitesse-dark',
    },
    codeTransformers: [transformerTwoslash()],
    languages: ['js', 'jsx', 'ts', 'tsx'],
    config: md => {
      md.use(groupIconMdPlugin)
    },
  },
})
