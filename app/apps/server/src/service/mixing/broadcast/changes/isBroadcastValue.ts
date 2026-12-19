import type { BroadcastValue } from './types'
import type { MixValue } from '../../types'

/** A value of the virtual mixer's broadcast mix, not of the console. */
export function isBroadcastValue(value: MixValue): value is BroadcastValue {
  return value.target.kind === 'broadcast'
}
