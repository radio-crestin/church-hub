import { chordsForSlide } from './chordsForSlide'
import { getChordVersionSlides } from './getChordVersionSlides'
import { captureSongSnapshot } from '../song-history/captureSongSnapshot'
import { recordSongEdit } from '../song-history/recordSongEdit'
import type { SongEditor } from '../song-history/types'
import { markSongManuallyEdited } from '../songs/markSongManuallyEdited'
import { getSlidesBySongId, upsertSongSlide } from '../songs/song-slides'

/**
 * Makes a version's chords the song's default ones, recorded in the song's
 * history. False when the version is gone.
 */
export function makeChordVersionDefault(
  songId: number,
  versionId: number,
  editor: SongEditor,
): boolean {
  const versionSlides = getChordVersionSlides(versionId)
  if (!versionSlides) return false

  const before = captureSongSnapshot(songId)
  getSlidesBySongId(songId).forEach((slide, index) => {
    upsertSongSlide({
      ...slide,
      chords: chordsForSlide(versionSlides, slide, index),
    })
  })
  markSongManuallyEdited(songId)
  const after = captureSongSnapshot(songId)
  if (before && after) {
    recordSongEdit({ songId, kind: 'chords_default', editor, before, after })
  }
  return true
}
