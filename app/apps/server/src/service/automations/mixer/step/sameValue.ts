import type { MixParamValue } from '../../../mixing/types'

/** A fader read back can be a step off what was written. */
const LEVEL_TOLERANCE_DB = 0.25
/** A frequency or a time read back can be a step off too: a step of its own scale. */
const RELATIVE_TOLERANCE = 0.01

/** The same setting, but for a mixer's rounding. */
export const sameValue = (a: MixParamValue | null, b: MixParamValue | null) =>
  typeof a === 'number' && typeof b === 'number'
    ? Math.abs(a - b) <
      Math.max(LEVEL_TOLERANCE_DB, Math.abs(b) * RELATIVE_TOLERANCE)
    : a === b
