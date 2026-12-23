# Next.js

Why can [`app/page.tsx`](./app/page.tsx) export `metadata`, `generateMetadata`, and
`revalidate` alongside a component, while [`app/components/Card.tsx`](./app/components/Card.tsx)
can export only the component?

The [config](./oxlint.config.ts) applies React rules to `app/**/*.tsx` and Next.js rules to
`app/**/*.{ts,tsx}`. Both files match both patterns, but only `app/page.tsx` matches the
App Router pattern `**/app/**/{page,layout,route}.{jsx,tsx}`. The factory allows the extra
exports only when a file matches all three patterns.

If you move `metadata` into `Card.tsx`, Oxlint reports `react/only-export-components`.
The factory also enables TypeScript and Vitest rules because `package.json` lists
`typescript` and `vitest` as direct dependencies.

## Running the Example

From the repository root, run:

```sh
mise run play next
```
