import type { OxlintConfig } from 'oxlint'

/** Short names of the built-in named blocks. */
export type BlockName =
  | 'javascript'
  | 'typescript'
  | 'jsx'
  | 'react'
  | 'nextjs'
  | 'vue'
  | 'node'
  | 'jest'
  | 'vitest'

/** One Oxlint rule entry, preserving severity tuples and options. */
export type RuleConfig = NonNullable<OxlintConfig['rules']>[string]

/** A map of Oxlint rule IDs to rule entries. */
export type Rules = Record<string, RuleConfig>

export interface ModuleOptions {
  /** Rule overrides for this named block. */
  overrides?: Rules
}

export interface TargetOptions extends ModuleOptions {
  /** File scopes for this target; replaces the default scope. */
  files?: string[]
}

export interface TypeScriptOptions extends ModuleOptions {
  /** Rule overrides for type-aware TypeScript rules. */
  overridesTypeAware?: Rules
}

export interface JsxOptions {
  /** Omitted: enabled when the react or vue target is active. `true` forces; `false` disables. */
  a11y?: boolean | TargetOptions
}

export interface OxlintOptions {
  /** Baseline JavaScript rules; always active on program files. */
  javascript?: ModuleOptions
  /** Detect typescript or @typescript/native-preview; a boolean overrides detection. */
  typescript?: boolean | TypeScriptOptions
  /** JSX module. `false` disables it; `a11y` controls jsx-a11y activation, files and overrides. */
  jsx?: boolean | JsxOptions
  /** Detected from react or react-dom. */
  react?: boolean | TargetOptions
  /** Detected from next. */
  nextjs?: boolean | TargetOptions
  /** Detected from vue. */
  vue?: boolean | TargetOptions
  /** Enabled by default; `false` disables. No `files` option; covers program files. */
  node?: boolean | ModuleOptions
  /** Detected from jest. */
  jest?: boolean | TargetOptions
  /** Detected from vitest. */
  vitest?: boolean | TargetOptions
  /**
   * Root config only. Oxlint reports an error if `options.typeAware` is set
   * in a nested config, even when set to `false`.
   *
   * For nested configs, use this package in the root config and set `typeAware` on the factory.
   * The factory records this setting on `globalThis` in Oxlint's JavaScript runtime. Nested
   * configs use that record to select rules, not to enable semantic linting. This requires a
   * compatible registry protocol and a shared JavaScript context.
   *
   * The root config must be evaluated first, and an exact `--type-aware` token before `--`
   * selects semantic replacements without changing the emitted default. Native roots, isolated
   * contexts, incompatible protocols, wrappers and later Composer or editor edits have the limits
   * documented in `src/native/README.md`.
   * @see https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect
   */
  typeAware?: boolean
  /**
   * Root config only. Oxlint reports an error if `options.typeCheck` is set
   * in a nested config, even when set to `false`.
   *
   * Controls compiler diagnostics only; neither this option nor `--type-check` selects
   * type-aware conditional rules.
   * @see https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect
   */
  typeCheck?: boolean
  /** Extend the default global ignores. A function receives the originals. */
  ignores?: string[] | ((originals: string[]) => string[])
  /** Rule overrides keyed by built-in block name. */
  overrides?: Partial<Record<BlockName, Rules>>
}
