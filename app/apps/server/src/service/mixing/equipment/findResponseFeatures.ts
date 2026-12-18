import { ends } from './ends'
import { niceHz } from './niceHz'
import { round } from './round'
import type { ResponseFeature } from './types'

const FEATURE_DB = 2

/** The peaks and dips of 2 dB or more on a grid, with their width at half height. */
export function findResponseFeatures(
  grid: number[],
  at: (hz: number) => number,
): ResponseFeature[] {
  const features: ResponseFeature[] = []
  grid.forEach((f, i) => {
    const db = at(f)
    const prev = at(grid[i - 1] ?? f / 2 ** (1 / 6))
    const next = at(grid[i + 1] ?? f * 2 ** (1 / 6))
    const kind =
      db >= FEATURE_DB && db >= prev && db > next
        ? 'peak'
        : db <= -FEATURE_DB && db <= prev && db < next
          ? 'dip'
          : null
    if (!kind) return
    const half = db / 2
    const crosses = (g: number) =>
      kind === 'peak' ? at(g) <= half : at(g) >= half
    const [first, last] = ends(grid)
    const lo = [...grid].reverse().find((g) => g < f && crosses(g)) ?? first
    const hi = grid.find((g) => g > f && crosses(g)) ?? last
    features.push({
      kind,
      hz: niceHz(f),
      db: round(db),
      widthOct: round(Math.log2(hi / lo), 2),
    })
  })
  return features
}
