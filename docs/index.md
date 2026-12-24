---
layout: home

hero:
  name: '@lumirelle/code-style'
  text: Opinionated code style configuration for Oxlint and Oxfmt
  tagline: Start with rules that match your dependencies, then customize them for each package or file.
  actions:
    - theme: brand
      text: Get Started
      link: /guide/
    - theme: alt
      text: Configuration
      link: /guide/configuration
features:
  - title: Automatic Detection
    details: Each config uses the nearest package.json to enable rules for TypeScript, React, Next.js, Vue, Jest, and Vitest.
  - title: File-Specific Rules
    details: Apply different rules to Jest and Vitest suites, or make an exception for legacy code without changing the rest of your project.
  - title: Optional Type-Aware Linting
    details: Enable type-aware rules for the whole workspace and choose whether Oxlint also reports TypeScript compiler errors.
---

> [!CAUTION]
> This major version is still in alpha testing. Its API and default rules may change.

Upgrading from the previous major version? Follow the [migration guide](/guide/migration)
to update your imports, options, and rule IDs.
