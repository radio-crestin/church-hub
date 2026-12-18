import { levelAt, medianOf, round } from './spectrumMath'
import type { FeedbackCandidate, SpectrumFrame, StandingPeak } from './types'

/** A peak must rise this far over what the mic heard before the first raise to be the loop's… */
const RISE_DB = 6
/** …or this far, when it is growing as fast as a runaway. */
const RUNAWAY_RISE_DB = 3

/** Mains hum and its harmonics: 50 or 60 Hz × 1-6, within 2%. */
function isMainsHum(hz: number): boolean {
  return [50, 60].some((mains) => {
    const n = Math.round(hz / mains)
    return n >= 1 && n <= 6 && Math.abs(hz / (n * mains) - 1) <= 0.02
  })
}

/**
 * The loop's rings, apart from peaks that were there before the gain went up (`before`: frames at the start level).
 * On an XR18 a 49 Hz hum standing 24 dB over its neighbours was once taken for a ring at the first step: the run backed
 * off 20 dB and notched it. A ring is new or grows with the gain: it rises RISE_DB over what was there before
 * (RUNAWAY_RISE_DB when running away), and mains hum must grow too.
 */
export function loopRings(
  candidates: FeedbackCandidate[],
  before: SpectrumFrame[],
): { rings: FeedbackCandidate[]; standing: StandingPeak[] } {
  const rings: FeedbackCandidate[] = []
  const standing: StandingPeak[] = []
  for (const c of candidates) {
    const beforeDb = before.length
      ? medianOf(before.map((f) => levelAt(f.hz, f.db, c.hz)))
      : -Infinity
    const rise = c.levelDb - beforeDb
    const hum = isMainsHum(c.hz) && c.growthDbPerS <= 0
    if (hum || rise < (c.verdict === 'feedback' ? RUNAWAY_RISE_DB : RISE_DB)) {
      standing.push({
        hz: c.hz,
        levelDb: c.levelDb,
        beforeDb: round(beforeDb, 1),
        why: hum ? 'hum' : 'already there',
      })
    } else {
      rings.push(c)
    }
  }
  return { rings, standing }
}
