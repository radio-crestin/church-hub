import type { SongTextMark } from './songTextMarks'
import type { SlideSpan } from './songTextSpanOnSlide'
import type { LocalSlide } from '../types'

/** Whether every character of the stretch carries the mark. */
export function slideSpanHasMark(
  slide: LocalSlide,
  span: Pick<SlideSpan, 'start' | 'end'>,
  mark: SongTextMark,
): boolean {
  const ranges = (slide.styleOverrides?.ranges ?? []).filter((r) => r[mark])
  let covered = span.start
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    if (r.start > covered) break
    covered = Math.max(covered, r.end)
    if (covered >= span.end) return true
  }
  return false
}
