import { slideChordLines, slideWords } from '@church-hub/song-formats'

import type { ChordMapping } from '~/features/songs/types'

interface SlideWithChords {
  content: string
  chords?: ChordMapping[] | null
  label?: string | null
}

const hasChords = (slide: SlideWithChords) =>
  !!slide.chords && slide.chords.length > 0

/**
 * Moves another slide's chords onto this slide's words: each chord stays on
 * the same line and the same word of that line. Chords are stored by word
 * position across the whole slide, so copying the positions as they are would
 * shift every chord after a line whose word count differs. A chord past the
 * end of its line here, or on a line this slide doesn't have, is left out.
 */
function borrowChords(
  source: SlideWithChords,
  content: string,
): ChordMapping[] {
  const target = slideWords(content)
  const borrowed: ChordMapping[] = []
  let lineStart = 0
  slideChordLines(source.content, source.chords).forEach((line, lineIndex) => {
    const targetLine = target[lineIndex]
    line.forEach(({ chord, charIndex }, wordInLine) => {
      if (chord && targetLine && wordInLine < targetLine.length) {
        const wordIndex = lineStart + wordInLine
        borrowed.push(
          charIndex ? { wordIndex, chord, charIndex } : { wordIndex, chord },
        )
      }
    })
    // The line break takes a position too.
    lineStart += (targetLine?.length ?? 0) + 1
  })
  return borrowed
}

/**
 * The chords to show over a slide.
 *
 * Priority:
 * 1. The slide's own chords (if it has any)
 * 2. Chords of another slide with the same label
 * 3. Fallback: odd slides (0-indexed) use the first chorded slide's chords,
 *    even slides the second's
 *
 * Borrowed chords are moved onto this slide's lines (borrowChords).
 */
export function resolveSlideChords(
  slideIndex: number,
  slides: SlideWithChords[],
): ChordMapping[] | null {
  const currentSlide = slides[slideIndex]
  if (!currentSlide) return null
  if (hasChords(currentSlide)) return currentSlide.chords ?? null

  const sameLabel = currentSlide.label
    ? slides.find((s) => s.label === currentSlide.label && hasChords(s))
    : undefined
  const chorded = slides.filter(hasChords)
  const source =
    sameLabel ??
    (chorded.length > 1 ? chorded[slideIndex % 2 === 0 ? 0 : 1] : chorded[0])
  if (!source) return null

  const borrowed = borrowChords(source, currentSlide.content)
  return borrowed.length > 0 ? borrowed : null
}
