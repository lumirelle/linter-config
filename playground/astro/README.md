# Astro

Oxlint checks both the frontmatter and the `<script>` block in
[`src/pages/index.astro`](./src/pages/index.astro). Since this project doesn't list TypeScript
as a dependency, the factory applies JavaScript rules, including `no-undef` and `no-debugger`,
to both parts of the page.

## Choosing the Language Rules

The [config](./oxlint.config.ts) uses the defaults. If you add `typescript` or
`@typescript/native-preview` as a direct dependency, the factory switches both parts of the
page to TypeScript rules and disables `no-undef`. Set `typescript: false` to keep JavaScript rules.

Oxlint matches the `.astro` path, so you can't select different rules for the frontmatter and
the script by changing their language. The package adds no checks for Astro markup, template
expressions, or styles. See [Components](../../docs/guide/components.md) for details.

## Running the Example

From the repository root, run:

```sh
mise run play astro
```

Compare the page with the [test fixture](../../test/fixtures/stacks/astro/diagnostics)
to see which errors Oxlint reports.
