import { useOwnVersionChords } from '~/features/chord-versions'
import type { ChordMapping, LocalSlide } from '../types'
import { chordsForSlide } from '../utils/chordsForSlide'
import { setSlideChords } from '../utils/setSlideChords'

/**
 * The chords the song editors show and change for each slide: the user's own
 * picked chord version when they have one (saved at once), else the song's
 * own chords in the draft. A slide not saved yet is always the draft's.
 */
export function useSlideChords(
  songId: number | null,
  slides: LocalSlide[],
  onSlidesChange: (slides: LocalSlide[]) => void,
) {
  const version = useOwnVersionChords(songId)
  const versionSlideId = (slide: LocalSlide | undefined) =>
    version && typeof slide?.id === 'number' ? slide.id : null

  return {
    /** The version being edited instead of the song's chords, if any. */
    versionName: version?.name ?? null,
    chordsOf: (index: number): ChordMapping[] => {
      const slide = slides[index]
      if (!slide) return []
      const slideId = versionSlideId(slide)
      return slideId !== null && version
        ? version.chordsOf(slideId)
        : chordsForSlide(slide)
    },
    setChordsOf: (index: number, chords: ChordMapping[] | null) => {
      const slideId = versionSlideId(slides[index])
      if (slideId !== null && version) {
        version.setChords(slideId, chords)
        return
      }
      onSlidesChange(
        slides.map((s, i) => (i === index ? setSlideChords(s, chords) : s)),
      )
    },
  }
}
