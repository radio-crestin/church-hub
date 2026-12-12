import type { HlsUpload } from './types'
import { cuesBetween } from '../subtitles/cuesBetween'
import type { Cue } from '../subtitles/types'

/**
 * The text on screen during segment `index`, timed on the video: its
 * wall-clock window (EXT-X-PROGRAM-DATE-TIME, EXTINF) mapped to media time,
 * which starts at 0:00 with the first segment.
 */
export function segmentCues(upload: HlsUpload, index: number): Cue[] {
  const segments = upload.playlist?.segments ?? []
  const segment = segments[index]
  if (!segment) return []
  const mediaStart = segments
    .slice(0, index)
    .reduce((sum, previous) => sum + previous.duration, 0)
  const from =
    segment.programDateTime ?? upload.session.startedAt + mediaStart * 1000
  return cuesBetween(
    upload.textChanges,
    from,
    from + segment.duration * 1000,
    from - mediaStart * 1000,
  )
}
