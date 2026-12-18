import type { ChordMapping } from '../songs/types'

/** One song slide's chords in a version, kept by its text and place. */
export interface ChordVersionSlide {
  content: string
  chords: ChordMapping[] | null
}

/** A user's own chords for a song, as the API shows it. */
export interface ChordVersion {
  id: number
  songId: number
  ownerUserId: number
  ownerName: string
  name: string
  /** The chords for each of the song's current slides, by slide id. */
  chordsBySlideId: Record<string, ChordMapping[] | null>
  createdAt: number
  updatedAt: number
}

/** A song's versions, and the one the asking user last picked (null: default). */
export interface SongChordVersions {
  versions: ChordVersion[]
  chordVersionId: number | null
  /** The song's own chords, by slide id. */
  defaultChordsBySlideId: Record<string, ChordMapping[] | null>
}
