import type { HlsUpload } from './types'
import { mediaStartOf } from '../playlist/mediaStartOf'
import { runStartOf } from '../playlist/runStartOf'
import { cuesBetween } from '../subtitles/cuesBetween'
import type { TimestampMap } from '../subtitles/renderVtt'
import type { Cue } from '../subtitles/types'

/**
 * The text on screen during segment `index`, timed on the playlist's
 * timeline: its wall-clock window (EXT-X-PROGRAM-DATE-TIME, EXTINF) mapped
 * to media time, which starts at 0:00 with the first segment.
 */
export function segmentCues(upload: HlsUpload, index: number): Cue[] {
  const segments = upload.playlist?.segments ?? []
  const segment = segments[index]
  if (!segment) return []
  const mediaStart = mediaStartOf(segments, index)
  const from =
    segment.programDateTime ?? upload.session.startedAt + mediaStart * 1000
  return cuesBetween(
    upload.textChanges,
    from,
    from + segment.duration * 1000,
    from - mediaStart * 1000,
  )
}

/**
 * Segment `index`'s X-TIMESTAMP-MAP: the first PTS of its run (the engine
 * restarts its timestamps at a discontinuity) at that run's media start;
 * null when that PTS is unknown.
 */
export function timestampMapOf(
  upload: HlsUpload,
  index: number,
): TimestampMap | null {
  const segments = upload.playlist?.segments ?? []
  const run = runStartOf(segments, index)
  const pts = upload.groupPts[run]
  if (pts === undefined || pts === null) return null
  return { pts, localSeconds: mediaStartOf(segments, run) }
}
