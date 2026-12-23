# React

The factory enables TypeScript rules because `package.json` lists `typescript` as a direct
dependency. The [config](./oxlint.config.ts) limits React, JSX accessibility, and Jest rules
to different sets of files:

- React and JSX accessibility rules apply to `src/**/*.tsx`. In
  [`src/App.tsx`](./src/App.tsx), the logo has alternative text and the counter button
  declares its `type` explicitly.
- Jest rules apply to `src/**/*.test.tsx`. That means
  Oxlint also checks [`src/App.test.tsx`](./src/App.test.tsx) for focused tests.

Each `files` pattern replaces the default scope. TSX files outside `src/` still use
TypeScript rules, but these three sets of rules no longer apply to them.

## Running the Example

From the repository root, run:

```sh
mise run play react
```
