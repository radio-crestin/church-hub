import type { ChordMapping, LocalSlide } from '../types'

/**
 * A slide's own chords (the song's default ones), by word position. The
 * editors read them through `useSlideChords`, which shows the user's own
 * chord version instead when that is their pick.
 */
export function chordsForSlide(
  slide: Pick<LocalSlide, 'chords'>,
): ChordMapping[] {
  return slide.chords ?? []
}
