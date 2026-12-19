import { SONG_EDITOR_MODE_KEY } from './preferredSongEditorMode'
import type { SongEditorMode } from '../components/song-editor/SongEditorModeSwitch'

/** Remembers the mode the operator switched to, for the next song they edit. */
export function saveSongEditorMode(mode: SongEditorMode): void {
  try {
    localStorage.setItem(SONG_EDITOR_MODE_KEY, mode)
  } catch {
    // Storage unavailable (private mode): the choice just won't persist.
  }
}
