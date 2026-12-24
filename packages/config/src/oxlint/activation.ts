import type { PackageManifest } from './project'
import { hasDirectDependency } from './project'
import type { BlockName, ModuleOptions, OxlintOptions, TargetOptions } from './types'

function resolvedToggle(value: boolean | object | undefined, detected: boolean): boolean {
  return value === undefined ? detected : value !== false
}

/**
 * Resolves JSX accessibility activation.
 *
 * An omitted `jsx` option follows React or Vue. A boolean or option object enables it,
 * unless the nested `a11y` toggle is explicitly false.
 */
function resolvedJsxToggle(jsx: OxlintOptions['jsx'], detected: boolean): boolean {
  if (jsx === undefined) {
    return detected
  }
  if (typeof jsx === 'boolean') {
    return jsx
  }
  return jsx.a11y !== false
}

/**
 * Resolves block activation from explicit options first and the owning manifest second.
 *
 * Semantic backends and TypeScript project settings do not participate here.
 */
export function resolveActivation(options: OxlintOptions, manifest: PackageManifest): Record<BlockName, boolean> {
  const declared = (name: string): boolean => hasDirectDependency(manifest, name)
  const react = resolvedToggle(options.react, declared('react') || declared('react-dom'))
  const vue = resolvedToggle(options.vue, declared('vue'))
  return {
    javascript: true,
    typescript: resolvedToggle(options.typescript, declared('typescript') || declared('@typescript/native-preview')),
    jsx: resolvedJsxToggle(options.jsx, react || vue),
    react,
    nextjs: resolvedToggle(options.nextjs, declared('next')),
    vue,
    node: resolvedToggle(options.node, true),
    jest: resolvedToggle(options.jest, declared('jest')),
    vitest: resolvedToggle(options.vitest, declared('vitest')),
  }
}

/** Returns the block options object, if the toggle is an object. */
export function moduleOptions<T extends ModuleOptions>(value: boolean | T | null | undefined): T | undefined {
  return typeof value === 'object' && value !== null ? value : undefined
}

/** Returns the nested `jsx.a11y` options object when accessibility is configured with one. */
export function jsxA11yOptions(options: OxlintOptions): TargetOptions | undefined {
  return typeof options.jsx === 'boolean' ? undefined : moduleOptions(options.jsx?.a11y)
}
