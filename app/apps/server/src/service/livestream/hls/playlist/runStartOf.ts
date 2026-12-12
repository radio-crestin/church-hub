import type { HlsSegment } from './types'

/**
 * The first segment of the run segment `index` belongs to: the run starts
 * at the playlist's start or at an EXT-X-DISCONTINUITY (the engine
 * restarted, its timestamps with it).
 */
export function runStartOf(segments: HlsSegment[], index: number): number {
  for (let at = index; at > 0; at--) {
    if (segments[at]?.discontinuity) return at
  }
  return 0
}
