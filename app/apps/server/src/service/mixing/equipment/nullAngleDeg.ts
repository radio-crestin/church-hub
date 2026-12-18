import { PATTERN_A } from './patternGainDb'
import { round } from './round'
import type { PolarPattern } from './types'

/** Where the pattern rejects most, in degrees off axis; null for omni. */
export function nullAngleDeg(pattern: PolarPattern): number | null {
  const a = PATTERN_A[pattern]
  if (a >= 1) return null
  if (a >= 0.5) return 180
  return round((Math.acos(-a / (1 - a)) * 180) / Math.PI, 0)
}
