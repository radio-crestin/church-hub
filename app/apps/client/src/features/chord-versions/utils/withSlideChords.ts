import type { ChordMapping } from '~/features/songs/types'

/**
 * Slides with the chords of `chordsBySlideId` in place of their own (as they
 * are without it). By slide id, so repeated choruses follow along.
 */
export function withSlideChords<T extends { id: number }>(
  slides: T[],
  chordsBySlideId: Record<string, ChordMapping[] | null> | null,
): T[] {
  if (!chordsBySlideId) return slides
  return slides.map((slide) => ({
    ...slide,
    chords: chordsBySlideId[String(slide.id)] ?? null,
  }))
}
