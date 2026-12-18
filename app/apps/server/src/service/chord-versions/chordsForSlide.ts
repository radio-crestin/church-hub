import type { ChordVersionSlide } from './types'
import type { ChordMapping } from '../songs/types'

/**
 * A version's chords for one of the song's slides: the version slide with
 * the same text (an edit may have moved it), else the one in its place,
 * else none.
 */
export function chordsForSlide(
  versionSlides: ChordVersionSlide[],
  slide: { content: string },
  index: number,
): ChordMapping[] | null {
  const same = versionSlides.find((entry) => entry.content === slide.content)
  if (same) return same.chords
  return versionSlides[index]?.chords ?? null
}
