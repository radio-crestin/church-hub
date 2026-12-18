import { MAX_DB, MAX_HZ, MIN_HZ } from './constants'
import type { PeqBand } from './types'

const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n))

/**
 * A band moved by the arrow keys: left/right a semitone in frequency (Shift
 * a quarter of one), up/down 0.5 dB of gain (Shift 0.1 dB); null for other keys.
 */
export function nudgeBand(
  band: PeqBand,
  key: string,
  fine: boolean,
): PeqBand | null {
  const octaves = (fine ? 1 / 48 : 1 / 12) * (key === 'ArrowRight' ? 1 : -1)
  const db = (fine ? 0.1 : 0.5) * (key === 'ArrowUp' ? 1 : -1)
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    return {
      ...band,
      freqHz: clamp(Math.round(band.freqHz * 2 ** octaves), MIN_HZ, MAX_HZ),
    }
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    return {
      ...band,
      gainDb: clamp(Math.round((band.gainDb + db) * 10) / 10, -MAX_DB, MAX_DB),
    }
  }
  return null
}
