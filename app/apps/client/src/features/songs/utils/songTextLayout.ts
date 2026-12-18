import { isSlideSeparatorLine } from './isSlideSeparatorLine'

const LABEL_LINE = /^\s*#\s*\S/

export interface SongTextLine {
  /** Where the line starts in the whole text. */
  start: number
  text: string
  /** The slide the line belongs to; null for a line between slides. */
  slide: number | null
  /** A `#C1` label line. */
  isLabel: boolean
  /** The slide's first line, where its number goes. */
  isFirst: boolean
  /** Where the line starts in its slide's lyrics (`SongTextBlock.lyrics`). */
  lyricStart: number
}

export interface SongTextBlock {
  /** The slide's lyric lines as typed, joined by line breaks. */
  lyrics: string
  /** Indexes into `SongTextLayout.lines`. */
  lines: number[]
}

export interface SongTextLayout {
  lines: SongTextLine[]
  /** One per slide, in the order `songTextToSlides` returns them. */
  blocks: SongTextBlock[]
}

/**
 * The song's text cut the way `splitSongText` cuts it, keeping where every
 * line sits, so a spot in the textarea can be traced to its slide and back.
 */
export function songTextLayout(text: string): SongTextLayout {
  const lines: SongTextLine[] = []
  const blocks: SongTextBlock[] = []
  let current: SongTextBlock | null = null
  let start = 0

  for (const lineText of text.split('\n')) {
    if (isSlideSeparatorLine(lineText)) {
      current = null
      lines.push(line(start, lineText, null, false, false, 0))
    } else {
      const isFirst = current === null
      if (!current) {
        current = { lyrics: '', lines: [] }
        blocks.push(current)
      }
      const isLabel = isFirst && LABEL_LINE.test(lineText)
      let lyricStart = 0
      if (!isLabel) {
        if (hasLyricLine(current, lines)) current.lyrics += '\n'
        lyricStart = current.lyrics.length
        current.lyrics += lineText
      }
      current.lines.push(lines.length)
      lines.push(
        line(start, lineText, blocks.length - 1, isLabel, isFirst, lyricStart),
      )
    }
    start += lineText.length + 1
  }
  return { lines, blocks }
}

function line(
  start: number,
  text: string,
  slide: number | null,
  isLabel: boolean,
  isFirst: boolean,
  lyricStart: number,
): SongTextLine {
  return { start, text, slide, isLabel, isFirst, lyricStart }
}

function hasLyricLine(block: SongTextBlock, lines: SongTextLine[]): boolean {
  return block.lines.some((i) => !lines[i].isLabel)
}
