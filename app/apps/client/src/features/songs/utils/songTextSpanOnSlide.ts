import { normalizeText } from '~/features/presentation/components/rendering/utils/normalizeText'
import { buildOffsetMap } from './remapStyleRanges'
import type { SongTextLayout } from './songTextLayout'
import { songTextLineAt } from './songTextLineAt'
import type { LocalSlide } from '../types'

export interface SlideSpan {
  slide: number
  start: number
  end: number
}

/**
 * The stretch of a slide's plain text that a selection in the song's text
 * covers, where its styling is stored. An empty selection takes the word the
 * caret is in, so a tap on a word and then on Bold is enough. A selection that
 * runs past its slide stops at the slide's end; one on a label line or between
 * slides covers nothing.
 */
export function songTextSpanOnSlide(
  layout: SongTextLayout,
  slides: LocalSlide[],
  selectionStart: number,
  selectionEnd: number,
): SlideSpan | null {
  const line = songTextLineAt(layout, selectionStart)
  if (line.slide === null || line.isLabel) return null
  const slide = slides[line.slide]
  if (!slide) return null

  const lyrics = layout.blocks[line.slide].lyrics
  let start = line.lyricStart + (selectionStart - line.start)
  const endLine = songTextLineAt(layout, selectionEnd)
  let end =
    endLine.slide === line.slide && !endLine.isLabel
      ? endLine.lyricStart +
        Math.min(selectionEnd - endLine.start, endLine.text.length)
      : lyrics.length
  if (start === end) {
    const [from, to] = wordAround(line.text, start - line.lyricStart)
    if (from === to) return null
    start = line.lyricStart + from
    end = line.lyricStart + to
  }

  const plain = normalizeText(slide.content, true)
  const map = buildOffsetMap(lyrics, plain)
  const from = map[start]
  const to = map[Math.min(end, lyrics.length)]
  return to > from ? { slide: line.slide, start: from, end: to } : null
}
/** The word around a caret, without the punctuation stuck to it. */
function wordAround(text: string, at: number): [number, number] {
  const isWordChar = (c: string | undefined) =>
    !!c && /[\p{L}\p{N}'’-]/u.test(c)
  let start = at
  let end = at
  while (isWordChar(text[start - 1])) start -= 1
  while (isWordChar(text[end])) end += 1
  return [start, end]
}
