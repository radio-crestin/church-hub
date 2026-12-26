import { placeInProgram } from './placeInProgram'
import { slideAfterChange } from './slideAfterChange'
import { getChordChoice } from '../chord-versions/getChordChoice'
import { CHORDS_FROM_ELSEWHERE } from '../live-sync/chordsFromElsewhere'
import { presentedSongSlides } from '../presentation/presentedSongSlides'
import { savedSongFields } from '../presentation/savedSongFields'
import type { TemporarySongContent } from '../presentation/types'

type Slides = TemporarySongContent['slides']

/** The slides, with the chords those of the same words were shown with. */
function withShownChords(slides: Slides, shown: Slides): Slides {
  return slides.map((slide) => {
    const same = shown.find(({ content }) => content === slide.content)
    return same ? { ...slide, chords: same.chords } : slide
  })
}

/**
 * A presented song as the library has it now, still at the slide it showed,
 * or null when the library has nothing newer to show: the song is gone or
 * without slides. `presentedElsewhere`: another device of the church shows
 * it, maybe with an edit that did not reach this library yet.
 */
export function songAsSaved(
  shown: TemporarySongContent,
  { presentedElsewhere = false } = {},
): TemporarySongContent | null {
  const song = savedSongFields(shown)
  if (!song) return null
  if (presentedElsewhere && song.songUpdatedAt < (shown.songUpdatedAt ?? 0)) {
    return null
  }
  const chordVersionId = shown.presenterUserId
    ? getChordChoice(shown.presenterUserId, song.songId)
    : shown.chordVersionId
  const slides = presentedSongSlides(song.songId, chordVersionId)
  if (slides.length === 0) return null

  const saved: TemporarySongContent = {
    ...shown,
    ...song,
    slides:
      chordVersionId === CHORDS_FROM_ELSEWHERE
        ? withShownChords(slides, shown.slides)
        : slides,
    chordVersionId,
    currentSlideIndex: slideAfterChange(
      shown.slides,
      shown.currentSlideIndex,
      slides,
    ),
  }
  return { ...saved, ...placeInProgram(saved, shown) }
}
