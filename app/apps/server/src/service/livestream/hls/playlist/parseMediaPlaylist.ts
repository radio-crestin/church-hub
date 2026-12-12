import type { HlsSegment, MediaPlaylist } from './types'

const tagValue = (line: string) => line.slice(line.indexOf(':') + 1)

/**
 * Reads a media playlist (EVENT or VOD). A segment with no
 * EXT-X-PROGRAM-DATE-TIME of its own starts where the one before ended.
 */
export function parseMediaPlaylist(text: string): MediaPlaylist {
  const playlist: MediaPlaylist = {
    targetDuration: 0,
    mediaSequence: 0,
    segments: [],
    ended: false,
  }
  let pending: Partial<HlsSegment> = {}

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('#EXT-X-TARGETDURATION:')) {
      playlist.targetDuration = Number(tagValue(line))
    } else if (line.startsWith('#EXT-X-MEDIA-SEQUENCE:')) {
      playlist.mediaSequence = Number(tagValue(line))
    } else if (line.startsWith('#EXT-X-PROGRAM-DATE-TIME:')) {
      pending.programDateTime = Date.parse(tagValue(line))
    } else if (line.startsWith('#EXTINF:')) {
      pending.duration = Number.parseFloat(tagValue(line))
    } else if (line === '#EXT-X-DISCONTINUITY') {
      pending.discontinuity = true
    } else if (line === '#EXT-X-ENDLIST') {
      playlist.ended = true
    } else if (!line.startsWith('#') && pending.duration !== undefined) {
      const previous = playlist.segments.at(-1)
      const carried =
        previous?.programDateTime != null
          ? previous.programDateTime + previous.duration * 1000
          : null
      playlist.segments.push({
        uri: line,
        duration: pending.duration,
        programDateTime: pending.programDateTime ?? carried,
        discontinuity: pending.discontinuity ?? false,
      })
      pending = {}
    }
  }
  return playlist
}
