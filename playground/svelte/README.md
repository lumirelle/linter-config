# Svelte

Oxlint extracts the `<script>` block from [`src/Counter.svelte`](./src/Counter.svelte).
Since this project doesn't list TypeScript as a dependency, the factory applies JavaScript
rules, including `no-undef` and `no-debugger`, to the script.

## Choosing the Language Rules

The [config](./oxlint.config.ts) uses the defaults. If you add `typescript` or
`@typescript/native-preview` as a direct dependency, the factory switches to TypeScript rules
and disables `no-undef`. Set `typescript: false` to keep JavaScript rules.

Oxlint matches the `.svelte` path, so adding `lang="ts"` to a script doesn't change the rules
for that component. The package adds no checks for Svelte markup, template expressions, or
styles. See [Components](../../docs/guide/components.md) for details.

## Running the Example

From the repository root, run:

```sh
mise run play svelte
```

Compare the component with the [test fixture](../../test/fixtures/stacks/svelte/diagnostics)
to see which errors Oxlint reports.
