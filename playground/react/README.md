# `react` Example

A React single-page consumer of the public native Oxlint configuration. TypeScript activates from
the `typescript` development dependency, while the example explicitly enables React, accessibility
and Jest with custom file scopes.

The configuration replaces the default accessibility and React scopes with `src/**/*.tsx`, and the
default Jest scope with `src/**/*.test.tsx`. The clean application demonstrates accessible TSX
markup, and `src/App.test.tsx` is a Jest suite that exercises the custom runner scope.

Intentional failures live in separate diagnostic fixtures in the test suite: missing image alt text,
a missing JSX key and a focused Jest test inside the custom scopes, plus matching files outside the
scopes that still receive only the TypeScript baseline.
