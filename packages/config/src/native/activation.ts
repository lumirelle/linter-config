import type { PackageManifest } from './project'
import type { BlockName, ModuleOptions, OxlintOptions, TargetOptions } from './types'
import { hasDirectDependency } from './project'

type TargetName = Exclude<BlockName, 'jsx'>

/** Which named blocks are active for one calling configuration. */
export interface ResolvedActivation extends Record<TargetName, boolean> {
  jsx: boolean
}

function resolvedToggle(value: boolean | object | undefined, detected: boolean): boolean {
  if (value === undefined) {
    return detected
  }
  return value !== false
}

function resolveAccessibility(options: OxlintOptions, react: boolean, vue: boolean): boolean {
  const jsx = options.jsx
  if (jsx === false) {
    return false
  }
  if (jsx === true) {
    return true
  }
  if (typeof jsx === 'object' && jsx !== null) {
    const a11y = jsx.a11y
    if (a11y === undefined) {
      return react || vue
    }
    return typeof a11y === 'boolean' ? a11y : true
  }
  return react || vue
}

/**
 * Resolves block activation from explicit options first and the owning manifest second.
 *
 * Semantic backends and TypeScript project settings do not participate here.
 */
export function resolveActivation(
  options: OxlintOptions,
  manifest: PackageManifest,
): ResolvedActivation {
  const declared = (name: string): boolean => hasDirectDependency(manifest, name)
  const react = resolvedToggle(options.react, declared('react') || declared('react-dom'))
  const vue = resolvedToggle(options.vue, declared('vue'))
  return {
    javascript: true,
    typescript: resolvedToggle(
      options.typescript,
      declared('typescript') || declared('@typescript/native-preview'),
    ),
    jsx: resolveAccessibility(options, react, vue),
    react,
    nextjs: resolvedToggle(options.nextjs, declared('next')),
    vue,
    node: resolvedToggle(options.node, true),
    jest: resolvedToggle(options.jest, declared('jest')),
    vitest: resolvedToggle(options.vitest, declared('vitest')),
  }
}

/** Returns the module-level options object, if the toggle is an object. */
export function moduleOptions<T extends ModuleOptions>(
  value: boolean | T | undefined,
): T | undefined {
  return typeof value === 'object' && value !== null ? value : undefined
}

/** Returns the nested `jsx.a11y` options object when accessibility is configured with one. */
export function jsxA11yOptions(options: OxlintOptions): TargetOptions | undefined {
  if (typeof options.jsx !== 'object' || options.jsx === null) {
    return undefined
  }
  const a11y = options.jsx.a11y
  return typeof a11y === 'object' && a11y !== null ? a11y : undefined
}
