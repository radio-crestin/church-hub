import { WINDOW_MS } from './analysisConstants'
import { round1 } from './round1'

/** The loudness over time in `points` steps (the loudest window of each), for a quick look at the shape. */
export function loudnessTimeline(
  mix: Float32Array,
  fromMs: number,
  points: number,
): Array<{ atMs: number; db: number }> {
  const step = Math.max(1, Math.ceil(mix.length / points))
  const out: Array<{ atMs: number; db: number }> = []
  for (let i = 0; i < mix.length; i += step) {
    let max = -120
    for (let j = i; j < Math.min(mix.length, i + step); j++) {
      max = Math.max(max, mix[j] as number)
    }
    out.push({ atMs: fromMs + i * WINDOW_MS, db: round1(max) })
  }
  return out
}
