import type { MixerValue } from './types'
import type { MixValue } from '../../types'

/** A setting of a mixer itself (added, renamed, removed), not of its sound. */
export function isMixerValue(value: MixValue): value is MixerValue {
  return value.target.kind === 'mixer'
}
