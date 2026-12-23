import type { Composer } from '@oxlint-flat-config/composer'
import type { ConfigInput } from 'oxlint-flat-config'
import type { OxlintOptions } from './types'
import { composer } from '@oxlint-flat-config/composer'
import { createBlocks } from './blocks'
import { resolveProject } from './project'
import { findCallerConfigLocation, selectTypeAware } from './semantic'

export type * from './types'
export type { Composer } from '@oxlint-flat-config/composer'
export type { ConfigInput } from 'oxlint-flat-config'

type Awaitable<T> = T | Promise<T>

/**
 * Creates the native Oxlint configuration for the calling project.
 *
 * The factory locates its calling config from the current stack, records an explicit root
 * `typeAware` value in a versioned shared-symbol registry on `globalThis`, and resolves
 * conditional rule selection from that record or an exact `--type-aware` CLI token before `--`.
 * Nested configs select the same rules without emitting inherited options. The root config must
 * evaluate first in a shared JavaScript context with a compatible registry protocol; see the
 * package README and configuration guide for the limits of native roots, wrappers, editors,
 * isolated contexts, protocol mismatches and later Composer edits.
 *
 * @param options - Flat native options; see {@link OxlintOptions}.
 * @param userConfigs - Native flat configs, nested arrays, falsy values or awaitables appended after built-ins.
 * @returns A thenable Composer of named blocks resolving to a native Oxlint config.
 */
function oxlint(options: OxlintOptions = {}, ...userConfigs: Awaitable<ConfigInput>[]): Composer {
  const location = findCallerConfigLocation()
  const typeAwareMode = selectTypeAware(location, options.typeAware)
  return composer(...createBlocks(options, resolveProject(location), typeAwareMode), ...userConfigs)
}

export { oxlint as default, oxlint }
