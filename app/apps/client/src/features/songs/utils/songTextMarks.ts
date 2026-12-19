import { normalizeText } from '~/features/presentation/components/rendering/utils/normalizeText'
import { buildOffsetMap } from './remapStyleRanges'
import type { SongTextLayout } from './songTextLayout'
import type { LocalSlide } from '../types'

export type SongTextMark = 'bold' | 'italic' | 'underline'

export const SONG_TEXT_MARKS: readonly SongTextMark[] = [
  'bold',
  'italic',
  'underline',
]

export interface SongTextSegment {
  text: string
  marks: SongTextMark[]
}

/**
 * Each line of the song's text cut where its slide's bold, italic and
 * underline start and end, so the text editor draws them in place.
 *
 * The styling is stored against the slide's plain text, so it is aligned onto
 * the lyrics as typed (which may hold a typo fixed a moment ago, or markdown
 * stars) the same way an edit moves it: character by character.
 */
export function songTextMarks(
  layout: SongTextLayout,
  slides: LocalSlide[],
): SongTextSegment[][] {
  const runsBySlide = layout.blocks.map((block, index) => {
    const slide = slides[index]
    const ranges = slide?.styleOverrides?.ranges ?? []
    const marked = ranges.filter((r) => r.bold || r.italic || r.underline)
    if (marked.length === 0) return []
    const plain = normalizeText(slide.content, true)
    const map = buildOffsetMap(plain, block.lyrics)
    const at = (offset: number) =>
      map[Math.max(0, Math.min(offset, plain.length))]
    return marked.map((r) => ({
      start: at(r.start),
      end: at(r.end),
      marks: SONG_TEXT_MARKS.filter((mark) => r[mark]),
    }))
  })

  return layout.lines.map((line) => {
    const runs =
      line.slide === null || line.isLabel ? [] : runsBySlide[line.slide]
    if (runs.length === 0 || !line.text) return [{ text: line.text, marks: [] }]

    const from = line.lyricStart
    const to = from + line.text.length
    const cuts = new Set([from, to])
    for (const run of runs) {
      if (run.start > from && run.start < to) cuts.add(run.start)
      if (run.end > from && run.end < to) cuts.add(run.end)
    }
    const points = [...cuts].sort((a, b) => a - b)
    return points.slice(0, -1).map((start, i) => {
      const end = points[i + 1]
      const marks = new Set<SongTextMark>()
      for (const run of runs) {
        if (run.start <= start && run.end >= end) {
          for (const mark of run.marks) marks.add(mark)
        }
      }
      return {
        text: line.text.slice(start - from, end - from),
        marks: SONG_TEXT_MARKS.filter((mark) => marks.has(mark)),
      }
    })
  })
}
