import type { HlsSegment } from './types'

/** Where segment `index` starts on the playlist's timeline, in seconds. */
export function mediaStartOf(segments: HlsSegment[], index: number): number {
  return segments
    .slice(0, index)
    .reduce((sum, segment) => sum + segment.duration, 0)
}
