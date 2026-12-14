/** Levels closer than this are the same (dB): a fader's steps are coarser. */
const LEVEL_TOLERANCE_DB = 0.01

export function sameMixValue(a: boolean | number, b: boolean | number) {
  if (typeof a === 'boolean' || typeof b === 'boolean') return a === b
  return Math.abs(a - b) < LEVEL_TOLERANCE_DB
}
