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
  /** Baseline JavaScript rules; always active on program files and cannot be disabled. */
  javascript?: ModuleOptions
  /**
   * Detect direct `typescript` or `@typescript/native-preview` declarations in the nearest package
   * manifest. A boolean overrides detection; an option object enables the target.
   */
  typescript?: boolean | TypeScriptOptions
  /**
   * JSX module. `false` disables accessibility; omitted accessibility follows active React or Vue.
   * `jsx.a11y` controls activation, files and overrides, and an option object enables it.
   */
  jsx?: boolean | JsxOptions
  /** Detect direct `react` or `react-dom`; a boolean overrides detection and an object enables. */
  react?: boolean | TargetOptions
  /** Detect direct `next`; a boolean overrides detection and an object enables. */
  nextjs?: boolean | TargetOptions
  /** Detect direct `vue`; a boolean overrides detection and an object enables. */
  vue?: boolean | TargetOptions
  /** Enabled by default; `false` disables. No `files` option; covers program files. */
  node?: boolean | ModuleOptions
  /** Detect direct `jest`; a boolean overrides detection and an object enables. */
  jest?: boolean | TargetOptions
  /** Detect direct `vitest`; a boolean overrides detection and an object enables. */
  vitest?: boolean | TargetOptions
  /**
   * Root config only. Oxlint reports an error if `options.typeAware` is set
   * in a nested config, even when set to `false`.
   * @see https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect
   */
  typeAware?: boolean
  /**
   * Root config only. Oxlint reports an error if `options.typeCheck` is set
   * in a nested config, even when set to `false`.
   * @see https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect
   */
  typeCheck?: boolean
  /** Extend the default global ignores. A function receives the originals. */
  ignores?: string[] | ((originals: string[]) => string[])
  /** Rule overrides keyed by built-in block name. */
  overrides?: Partial<Record<BlockName, Rules>>
}
