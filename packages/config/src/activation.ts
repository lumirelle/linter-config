import type { PackageManifest } from './project'
import type { BlockName, ModuleOptions, OxlintOptions, TargetOptions } from './types'
import { hasDirectDependency } from './project'

function resolvedToggle(value: boolean | object | undefined, detected: boolean): boolean {
  return value === undefined ? detected : value !== false
}

/**
 * Resolves block activation from explicit options first and the owning manifest second.
 *
 * Semantic backends and TypeScript project settings do not participate here.
 */
export function resolveActivation(
  options: OxlintOptions,
  manifest: PackageManifest,
): Record<BlockName, boolean> {
  const declared = (name: string): boolean => hasDirectDependency(manifest, name)
  const react = resolvedToggle(options.react, declared('react') || declared('react-dom'))
  const vue = resolvedToggle(options.vue, declared('vue'))
  return {
    javascript: true,
    typescript: resolvedToggle(
      options.typescript,
      declared('typescript') || declared('@typescript/native-preview'),
    ),
    jsx:
      typeof options.jsx === 'boolean'
        ? options.jsx
        : resolvedToggle(options.jsx?.a11y, react || vue),
    react,
    nextjs: resolvedToggle(options.nextjs, declared('next')),
    vue,
    node: resolvedToggle(options.node, true),
    jest: resolvedToggle(options.jest, declared('jest')),
    vitest: resolvedToggle(options.vitest, declared('vitest')),
  }
}

/** Returns the block options object, if the toggle is an object. */
export function moduleOptions<T extends ModuleOptions>(
  value: boolean | T | undefined,
): T | undefined {
  return typeof value === 'object' && value !== null ? value : undefined
}

/** Returns the nested `jsx.a11y` options object when accessibility is configured with one. */
export function jsxA11yOptions(options: OxlintOptions): TargetOptions | undefined {
  return typeof options.jsx === 'object' ? moduleOptions(options.jsx?.a11y) : undefined
}
