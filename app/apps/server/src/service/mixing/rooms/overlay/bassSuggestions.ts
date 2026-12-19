import type { OverlayAcoustics } from './overlayTypes'
import type { Speaker, Vec3 } from '../types'

/** How much smoother (dB) a place must be for the placement advice to suggest it (placement.rs): a seat, a sub. */
const SEAT_GAIN_DB = 1.5
const SUB_GAIN_DB = 2

/** Where the predicted placement search found smoother bass, for a seat or a sub, worth a move. */
export function bassSuggestions(
  acoustics: OverlayAcoustics,
  speakers: Speaker[],
): { position: Vec3; label: string }[] {
  return Object.entries(acoustics.predictedPositions).flatMap(
    ([key, found]) => {
      const best = Array.isArray(found?.best) ? found.best[0] : found?.best
      const sub = key.startsWith('sub:')
        ? speakers.find((s) => s.id === key.slice(4))
        : undefined
      const gain = (found?.currentSpreadDb ?? 0) - (found?.bestSpreadDb ?? 0)
      if (!best || gain < (sub ? SUB_GAIN_DB : SEAT_GAIN_DB)) return []
      return [
        {
          position: best,
          label: sub ? `${sub.name}: smoother here` : 'smoother seat',
        },
      ]
    },
  )
}
