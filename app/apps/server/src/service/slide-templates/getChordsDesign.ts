import { getFactoryDesign } from './getFactoryDesign'
import type { TemplateDesign } from './types'

/** Chords at this share of the lyrics size (SongContentConfig.chordScale). */
const CHORD_SCALE = 0.6

/**
 * The musicians' screen: the stage design (black, big lyrics top-left, the
 * key, the clock) with the song's title shown, room for the chords above
 * each line and the next slide's words in the bottom strip.
 */
export function getChordsDesign(): TemplateDesign {
  const design = getFactoryDesign('stage')
  const song = design.layouts.song
  const songTitle = song.songTitle as Record<string, unknown>
  design.layouts.song = {
    ...song,
    songTitle: { ...songTitle, hidden: false },
    chordScale: CHORD_SCALE,
  }
  return { ...design, nextSlide: { ...design.nextSlide, enabled: true } }
}
