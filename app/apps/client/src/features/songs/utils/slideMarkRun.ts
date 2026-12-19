import type { SongTextMark } from './songTextMarks'
import type { SlideSpan } from './songTextSpanOnSlide'
import type { LocalSlide } from '../types'

/**
 * The whole run of a mark that a stretch sits in: the caret on one word of a
 * bold phrase gives the phrase, so one tap on B takes the highlight off
 * without selecting it first.
 */
export function slideMarkRun(
  slide: LocalSlide,
  span: SlideSpan,
  mark: SongTextMark,
): SlideSpan {
  const ranges = (slide.styleOverrides?.ranges ?? [])
    .filter((r) => r[mark])
    .sort((a, b) => a.start - b.start)
  let { start, end } = span
  let grown = true
  while (grown) {
    grown = false
    for (const r of ranges) {
      if (r.start <= end && r.end >= start) {
        if (r.start < start || r.end > end) grown = true
        start = Math.min(start, r.start)
        end = Math.max(end, r.end)
      }
    }
  }
  return { ...span, start, end }
}
