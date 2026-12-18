import { htmlToMarkdown } from './slidesMarkdown'
import type { LocalSlide } from '../types'

/**
 * One slide as a block of the song's text: an optional `#label` line, then
 * its lyrics, a line each.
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
  const label = slide.label?.trim()
  return [...(label ? [`#${label}`] : []), ...lines].join('\n')
}
