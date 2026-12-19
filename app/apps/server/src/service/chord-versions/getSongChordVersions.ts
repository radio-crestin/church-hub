import { getChordChoice } from './getChordChoice'
import { listChordVersions } from './listChordVersions'
import type { SongChordVersions } from './types'
import { getSlidesBySongId } from '../songs/song-slides'

/** A song's chord versions, its own chords, and what `userId` last picked. */
export function getSongChordVersions(
  songId: number,
  userId: number | undefined,
): SongChordVersions {
  return {
    versions: listChordVersions(songId),
    chordVersionId: userId ? getChordChoice(userId, songId) : null,
    defaultChordsBySlideId: Object.fromEntries(
      getSlidesBySongId(songId).map((slide) => [
        String(slide.id),
        slide.chords,
      ]),
    ),
  }
}
