# TypeScript Config

`@lumirelle/code-style` provides shared `tsconfig.json` fragments for TypeScript, Vue and React
projects through subpath exports.

> [!NOTE]
> The TypeScript configs require `typescript >=7.1.0`.

## Configuration

### `@lumirelle/code-style/ts`

For TypeScript projects.

### `@lumirelle/code-style/vue`

For Vue projects. Sets `jsx` to `preserve`, `jsxImportSource` to `vue`, limits `lib` to
`ES2022` and `DOM`, and configures `@vue/content-mapper` for `.vue` files and VitePress `.vue.md`
files. Run TypeScript or `tsrs` with `--runExternalCode` to enable the content mapper.

### `@lumirelle/code-style/react`

For React projects. Sets `jsx` to `react-jsx` and limits `lib` to `ES2022` and `DOM`.

The `vue` and `react` configs assume [Vite](https://vitejs.dev/) and limit the language level to
**ES2022** to [align with Vite's default build target](https://vite.dev/config/build-options.html#build-target).

## Usage

1. Install `@lumirelle/code-style` and the referenced type packages you need:

   ```sh
   nub add -D @lumirelle/code-style
   # Or use pnpm
   pnpm add -D @lumirelle/code-style
   # Or use npm
   npm install -D @lumirelle/code-style
   # ...

   # Referenced types
   # For example, if you are building a Node.js package:
   nub add -D @types/node
   # ...Or else
   ```

2. Extend the config that fits your project in `tsconfig.json`:

   ```json
   {
     "extends": "@lumirelle/code-style/ts"
   }
   ```

   Use `@lumirelle/code-style/vue` for Vue applications and `@lumirelle/code-style/react` for React
   applications.

3. Choose the example closest to your project:

   - [Library](https://github.com/lumirelle/code-style/tree/main/packages/config/examples/lib): TypeScript library.
     - [Basic](https://github.com/lumirelle/code-style/tree/main/packages/config/examples/lib/basic)
     - [Monorepo](https://github.com/lumirelle/code-style/tree/main/packages/config/examples/lib/monorepo)
   - [Application](https://github.com/lumirelle/code-style/tree/main/packages/config/examples/app): Application.
     - [Vue](https://github.com/lumirelle/code-style/tree/main/packages/config/examples/app/vue)
     - [React](https://github.com/lumirelle/code-style/tree/main/packages/config/examples/app/react)

## Migrating from `@lumirelle/tsconfig`

If you are upgrading from `@lumirelle/tsconfig`, see
[Migrating from `@lumirelle/tsconfig`](./migrating-from-tsconfig.md).

## Real-World Examples

To see real-world examples:

- TypeScript library project: [lumirelle/starter-ts](https://github.com/lumirelle/starter-ts)
- TypeScript monorepo library project: [lumirelle/starter-ts-monorepo](https://github.com/lumirelle/starter-ts-monorepo)
- Vue application project: [lyrachanter/lumirelle.me](https://github.com/lyrachanter/lumirelle.me/commit/0568b2cd90bba89ca3ae0af1306f9705a298b4d4)
