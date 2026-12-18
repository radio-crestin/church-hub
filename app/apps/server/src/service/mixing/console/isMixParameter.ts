import type { ParameterMetadata } from '@church-hub/mixer-osc'

import { mixScope } from './mixScope'
import type { SceneFamily } from '../scenes/types'

/**
 * Whether a reported address is part of the mix the operator owns, by the
 * one rule (mixScope): its sound and its setup are, the console's own state
 * (`/-stat/*` like solo and the selected strip, `/-prefs/*`, `/-show/*`) and
 * read-only values are not, so they are never logged, locked or undone.
 */
export function isMixParameter(
  address: string,
  meta: ParameterMetadata | undefined,
  family: SceneFamily,
): boolean {
  return !meta?.readonly && mixScope(address, family) !== null
}
