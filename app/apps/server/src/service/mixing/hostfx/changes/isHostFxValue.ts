import type { HostFxValue } from './types'
import type { MixValue } from '../../types'

/** A value of the virtual mixer's Host FX, not of the console. */
export function isHostFxValue(value: MixValue): value is HostFxValue {
  return value.target.kind === 'hostfx'
}
