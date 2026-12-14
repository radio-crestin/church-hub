import { MAX_DB, MIN_DB } from '../constants'

/**
 * The console's fader law (X32 and X Air): where a level sits on the travel,
 * 0 (bottom, -∞) to 1 (top, +10 dB), with 0 dB three quarters up.
 */
export function dbToPosition(db: number): number {
  const d = Math.min(MAX_DB, Math.max(MIN_DB, db))
  if (d >= -10) return (d + 30) / 40
  if (d >= -30) return (d + 50) / 80
  if (d >= -60) return (d + 70) / 160
  return (d + 90) / 480
}

/** The level at a point of the travel, rounded to a tenth of a dB. */
export function positionToDb(position: number): number {
  const p = Math.min(1, Math.max(0, position))
  const db =
    p >= 0.5
      ? p * 40 - 30
      : p >= 0.25
        ? p * 80 - 50
        : p >= 0.0625
          ? p * 160 - 70
          : p * 480 - 90
  return Math.round(db * 10) / 10
}
