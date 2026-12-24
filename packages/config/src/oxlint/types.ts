import type { OxlintConfig } from 'oxlint'
import type { IgnorePatterns } from '../ignores'

/** Short names of the built-in named blocks. */
export type BlockName = 'javascript' | 'typescript' | 'jsx' | 'react' | 'nextjs' | 'vue' | 'node' | 'jest' | 'vitest'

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
  /**
   * Project type. Defaults to `'lib'`, which requires explicit function return types.
   * `'app'` disables `typescript/explicit-function-return-type` and
   * `typescript/explicit-module-boundary-types` by default.
   */
  type?: 'lib' | 'app'
  /** Baseline JavaScript rules; always active on program files and cannot be disabled. */
  javascript?: ModuleOptions
  /**
   * Detect direct `typescript` or `@typescript/native-preview` declarations in the nearest package
   * manifest. A boolean overrides detection; an option object enables the target.
   */
  typescript?: boolean | TypeScriptOptions
  /**
   * JSX block. `false` disables accessibility; omitted accessibility follows active React or Vue.
   * `true` or an option object enables accessibility unless `jsx.a11y` is `false`.
   * `jsx.a11y` also controls files and overrides, and an option object there enables it.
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
   *
   * For nested configs, use this package in the root config and set `typeAware` on the factory.
   * The factory records this setting on `globalThis` in Oxlint's JavaScript runtime. Nested
   * configs use that record to select rules, not to enable semantic linting. This requires a
   * compatible registry protocol and a shared JavaScript context.
   *
   * The root config must evaluate first, and an exact `--type-aware` token before `--` selects
   * semantic replacements without changing the emitted default. Oxlint owns type-aware backend
   * selection and project resolution; install `tsrs` (recommended) or `oxlint-tsgolint` separately.
   * Native roots, isolated contexts, incompatible protocols, wrappers and later Composer or editor
   * changes follow the limits documented in the package README, configuration guide and Oxlint
   * nested configuration reference.
   * @see https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect
   */
  typeAware?: boolean
  /**
   * Root config only. Oxlint reports an error if `options.typeCheck` is set
   * in a nested config, even when set to `false`.
   *
   * Controls compiler diagnostics only and requires type-aware linting to be enabled; neither this
   * option nor `--type-check` selects type-aware conditional rules. Set it on the root factory call:
   * nested rule selection uses the shared root registry, which requires the root config to evaluate
   * first in a shared JavaScript context with a compatible registry protocol. Nested configs never
   * emit inherited root options. Native roots, isolated contexts, protocol mismatches, wrappers and
   * later Composer or editor changes follow the limits documented in the package README and
   * configuration guide.
   * @see https://oxc.rs/docs/guide/usage/linter/nested-config.html#what-to-expect
   */
  typeCheck?: boolean
  /** Extend the default global ignores. A function receives the originals. */
  ignores?: IgnorePatterns
  /** Rule overrides keyed by built-in block name. */
  overrides?: Partial<Record<BlockName, Rules>>
}
