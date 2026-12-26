import type { ChordMapping } from '~/features/songs/types'

interface ChordedSlide {
  chords?: ChordMapping[] | null
}

const chordKey = (slide: ChordedSlide) =>
  JSON.stringify(
    (slide.chords ?? []).map(({ wordIndex, charIndex = 0, chord }) => [
      wordIndex,
      charIndex,
      chord,
    ]),
  )

/** Whether two copies of a song's slides carry the same chords, slide by slide. */
export function sameSlideChords(
  a: readonly ChordedSlide[],
  b: readonly ChordedSlide[],
): boolean {
  return a.every((slide, index) => chordKey(slide) === chordKey(b[index]))
}
