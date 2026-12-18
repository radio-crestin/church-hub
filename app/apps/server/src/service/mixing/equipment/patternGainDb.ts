import type { PolarPattern } from './types'

/** First-order patterns as a + (1 - a)·cos θ; a shotgun counts as a hypercardioid off the axis. */
export const PATTERN_A: Record<PolarPattern, number> = {
  omni: 1,
  'wide-cardioid': 0.7,
  cardioid: 0.5,
  supercardioid: 0.37,
  hypercardioid: 0.25,
  shotgun: 0.25,
  'figure-8': 0,
}

/** Real mics never reject more than this in their nulls. */
export const PATTERN_FLOOR_DB = -30

/** Pickup in dB relative to on-axis at an angle off the mic's axis (floored at -30 dB). */
export function patternGainDb(pattern: PolarPattern, deg: number): number {
  const a = PATTERN_A[pattern]
  const g = Math.abs(a + (1 - a) * Math.cos((deg * Math.PI) / 180))
  return Math.max(PATTERN_FLOOR_DB, 20 * Math.log10(g || 1e-6))
}
