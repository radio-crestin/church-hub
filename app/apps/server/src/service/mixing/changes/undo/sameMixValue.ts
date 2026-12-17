import type { MixParamValue } from '../../types'

/** Levels closer than this are the same (dB): a fader's steps are coarser. */
const LEVEL_TOLERANCE_DB = 0.01

export function sameMixValue(a: MixParamValue, b: MixParamValue) {
  if (typeof a !== 'number' || typeof b !== 'number') return a === b
  return Math.abs(a - b) < LEVEL_TOLERANCE_DB
}
