import { slideSpanHasMark } from './slideSpanHasMark'
import type { SongTextMark } from './songTextMarks'
import type { SlideSpan } from './songTextSpanOnSlide'
import { updateSlideStyleRange } from './updateSlideStyleRange'
import type { LocalSlide } from '../types'

/**
 * Puts bold, italic or underline on a stretch of a slide, or takes it off when
 * the whole stretch already has it, the way a text editor's B button does.
 */
export function toggleSlideMark(
  slides: LocalSlide[],
  span: SlideSpan,
  mark: SongTextMark,
): LocalSlide[] {
  const slide = slides[span.slide]
  const on = slideSpanHasMark(slide, span, mark)
  const styleOverrides = updateSlideStyleRange(slide.styleOverrides, span, {
    [mark]: !on,
  })
  return slides.map((s, i) => (i === span.slide ? { ...s, styleOverrides } : s))
}
