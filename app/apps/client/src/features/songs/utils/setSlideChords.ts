import type { ChordMapping, LocalSlide } from '../types'

/**
 * The slide with these chords. The one place the editors write them, the
 * counterpart of `chordsForSlide`.
 */
export function setSlideChords<T extends Pick<LocalSlide, 'chords'>>(
  slide: T,
  chords: ChordMapping[] | null,
): T {
  return { ...slide, chords: chords?.length ? chords : null }
}
