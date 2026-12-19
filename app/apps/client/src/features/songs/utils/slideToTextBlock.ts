import { htmlToMarkdown } from './slidesMarkdown'
import type { LocalSlide } from '../types'

/**
 * One slide as a block of the song's text: its lyrics, a line each.
 *
 * The slide's label stays out of the text: the text editor shows it beside
 * the block, and keeps it when the block is edited (see `songTextToSlides`).
 * A `#label` line typed at the top of a block still sets it.
 *
 * Chords stay out of the text: they are placed over the words with the text
 * editor's chords view, and kept on their words when the text is edited (see
 * `songTextToSlides`). Blank lines inside a slide are left out: in the text a
 * blank line starts the next slide.
 */
export function slideToTextBlock(slide: LocalSlide): string {
  const lines = htmlToMarkdown(slide.content)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return lines.join('\n')
}
