import type { SongTextLayout, SongTextLine } from './songTextLayout'

/** The line of the song's text that an offset falls on. */
export function songTextLineAt(
  layout: SongTextLayout,
  offset: number,
): SongTextLine {
  let found = layout.lines[0]
  for (const candidate of layout.lines) {
    if (candidate.start > offset) break
    found = candidate
  }
  return found
}
