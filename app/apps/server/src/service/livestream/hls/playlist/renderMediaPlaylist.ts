import type { HlsSegment, MediaPlaylist } from './types'

/**
 * A media playlist of `segments` (those already in the bucket), each named
 * by `uriOf`: the video's, or its subtitles' mirroring the same durations.
 * It ends (EXT-X-ENDLIST) only when `ended`.
 */
export function renderMediaPlaylist(
  source: MediaPlaylist,
  segments: HlsSegment[],
  options: { ended: boolean; uriOf: (segment: HlsSegment) => string },
): string {
  const longest = Math.max(
    source.targetDuration,
    ...segments.map((segment) => Math.ceil(segment.duration)),
  )
  const lines = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    `#EXT-X-TARGETDURATION:${longest}`,
    `#EXT-X-MEDIA-SEQUENCE:${source.mediaSequence}`,
    '#EXT-X-PLAYLIST-TYPE:EVENT',
  ]
  for (const segment of segments) {
    if (segment.discontinuity) lines.push('#EXT-X-DISCONTINUITY')
    if (segment.programDateTime !== null) {
      lines.push(
        `#EXT-X-PROGRAM-DATE-TIME:${new Date(segment.programDateTime).toISOString()}`,
      )
    }
    lines.push(
      `#EXTINF:${+segment.duration.toFixed(6)},`,
      options.uriOf(segment),
    )
  }
  if (options.ended) lines.push('#EXT-X-ENDLIST')
  return `${lines.join('\n')}\n`
}
