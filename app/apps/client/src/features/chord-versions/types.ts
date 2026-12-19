import type { ChordMapping } from '~/features/songs/types'

/** A user's own chords for a song (the server's chord_versions). */
export interface ChordVersion {
  id: number
  songId: number
  ownerUserId: number
  ownerName: string
  name: string
  /** The chords of each of the song's slides, by slide id. */
  chordsBySlideId: Record<string, ChordMapping[] | null>
  createdAt: number
  updatedAt: number
}

/** A song's versions, and the one this user last picked (null: default). */
export interface SongChordVersions {
  versions: ChordVersion[]
  chordVersionId: number | null
  /** The song's own chords, by slide id. */
  defaultChordsBySlideId: Record<string, ChordMapping[] | null>
}
