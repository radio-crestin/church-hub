import type { SyncPattern } from '../types'

const STEP_S = 0.01
const NEAR_S = 0.1

/**
 * When the second sound took over, on the clip's timeline: where the pattern fits the flashes of a camera best. The
 * change itself came a moment later or earlier, in the silence between the rounds.
 */
export function splitRounds(
  flashes: number[],
  pattern: SyncPattern,
): number | null {
  const { offsetsMs, switchAtMs } = pattern
  if (switchAtMs === undefined || flashes.length === 0) return null
  const last = flashes[flashes.length - 1] ?? 0
  let best = { start: 0, matches: 0, error: Number.POSITIVE_INFINITY }
  for (let start = 0; start <= last; start += STEP_S) {
    let matches = 0
    let error = 0
    for (const ms of offsetsMs) {
      const at = start + ms / 1000
      const miss = Math.min(...flashes.map((flash) => Math.abs(flash - at)))
      if (miss > NEAR_S) continue
      matches++
      error += miss
    }
    if (
      matches > best.matches ||
      (matches === best.matches && error < best.error)
    ) {
      best = { start, matches, error }
    }
  }
  return best.start + switchAtMs / 1000
}
