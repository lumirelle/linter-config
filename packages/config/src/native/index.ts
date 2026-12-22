import type { Composer } from '@oxlint-flat-config/composer'
import type { ConfigInput } from 'oxlint-flat-config'
import type { OxlintOptions } from './types'
import { composer } from '@oxlint-flat-config/composer'
import { createBlocks } from './blocks'
import { resolveProject } from './project'

export type * from './types'
export type { Composer, ConfigInput }

type Awaitable<T> = T | Promise<T>

/**
 * Stage the native Oxlint factory internally before the public cutover.
 *
 * Built as `dist/native.mjs` and `dist/native.d.mts` for consumer-boundary tests; it is not a
 * package export. The Root entry switches to this module in #76 without changing its shape.
 *
 * @param options - Flat native options; see {@link OxlintOptions}.
 * @param userConfigs - Native flat configs, nested arrays, falsy values or awaitables appended after built-ins.
 * @returns A thenable Composer of named blocks resolving to a native Oxlint config.
 */
function oxlint(options: OxlintOptions = {}, ...userConfigs: Awaitable<ConfigInput>[]): Composer {
  return composer(...createBlocks(options, resolveProject()), ...userConfigs)
}

export { oxlint as default, oxlint }
