import type { ChordMapping, LocalSlide } from '../types'

/**
 * A slide's chords, by word position. The one place the editors read them, so
 * where they come from (today the slide itself, later the operator's chord
 * version) changes here alone.
 */
export function chordsForSlide(
  slide: Pick<LocalSlide, 'chords'>,
): ChordMapping[] {
  return slide.chords ?? []
}
