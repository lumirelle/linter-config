# `next` Example

A Next.js App Router consumer of the public native Oxlint configuration. TypeScript and Vitest
activate from the manifest, while the example explicitly enables React and Next.js with custom
scopes.

The React scope covers `app/**/*.tsx` and the Next.js scope covers `app/**/*.{ts,tsx}`. Their
intersection with the App Router route files allows the reviewed route exports, including
`metadata`, `generateMetadata` and `revalidate`, on `app/page.tsx`. Ordinary components such as
`app/components/Card.tsx` stay on the stricter `react/only-export-components` rule and export only
their component.

Intentional failures live in separate diagnostic fixtures in the test suite: an ordinary component
that exports `metadata` reports `react/only-export-components`, while the same exports on an allowed
route and outside the custom scopes stay clean.
