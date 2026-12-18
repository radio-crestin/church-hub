import { WINDOW_MS } from './analysisConstants'
import { percentile99 } from './percentile99'
import { round1 } from './round1'
import type { TrackLevels } from './types'

/**
 * A track's peak and 99th percentile over part of what was analysed (`fromMs`..`toMs`, on the clock of the analysis
 * that started at `startMs`): the loudest section's levels.
 */
export function levelsBetween(
  levels: Pick<TrackLevels, 'peaks'>,
  startMs: number,
  fromMs: number,
  toMs: number,
): { peakDbfs: number; p99Dbfs: number } {
  const from = Math.max(0, Math.floor((fromMs - startMs) / WINDOW_MS))
  const to = Math.min(
    levels.peaks.length,
    Math.ceil((toMs - startMs) / WINDOW_MS),
  )
  const part = levels.peaks.subarray(from, Math.max(from, to))
  return {
    peakDbfs: round1(part.reduce((max, db) => Math.max(max, db), -120)),
    p99Dbfs: percentile99(part),
  }
}
