import { captureSongSnapshot } from './captureSongSnapshot'
import { recordSongEdit } from './recordSongEdit'
import type { SongEditor } from './types'
import { markSongManuallyEdited } from '../songs/markSongManuallyEdited'
import { upsertSongSlide } from '../songs/song-slides'
import type { SongSlide, UpsertSongSlideInput } from '../songs/types'

/**
 * Saves one slide of a song like `upsertSongSlide`, as a manual edit of the
 * song: it records who changed what in the song's history, the way a save of
 * the whole song does, and leaves the song's other slides untouched.
 */
export function saveSongSlideWithHistory(
  input: UpsertSongSlideInput,
  editor: SongEditor,
): SongSlide | null {
  const before = captureSongSnapshot(input.songId)
  const slide = upsertSongSlide(input)
  if (!slide) return null

  markSongManuallyEdited(input.songId)
  const after = captureSongSnapshot(input.songId)
  if (before && after) {
    recordSongEdit({
      songId: input.songId,
      kind: 'edited',
      editor,
      before,
      after,
    })
  }
  return slide
}
