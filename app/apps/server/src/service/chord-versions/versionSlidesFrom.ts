import { chordsForSlide } from './chordsForSlide'
import type { ChordVersionSlide } from './types'
import { getSlidesBySongId } from '../songs/song-slides'
import type { ChordMapping } from '../songs/types'

/**
 * A version's slides for the song as it is now: `base`'s chords (the song's
 * own when absent) with `chordsBySlideId`'s laid over them.
 */
export function versionSlidesFrom(
  songId: number,
  base: ChordVersionSlide[] | null,
  chordsBySlideId: Record<string, ChordMapping[] | null> = {},
): ChordVersionSlide[] {
  return getSlidesBySongId(songId).map((slide, index) => ({
    content: slide.content,
    chords:
      String(slide.id) in chordsBySlideId
        ? (chordsBySlideId[String(slide.id)] ?? null)
        : base
          ? chordsForSlide(base, slide, index)
          : slide.chords,
  }))
}
