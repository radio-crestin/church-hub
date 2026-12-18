import type { SongEditorMode } from '../components/song-editor/SongEditorModeSwitch'

export const SONG_EDITOR_MODE_KEY = 'song-editor:mode'

/**
 * The mode the song editor opens on: the one last chosen on this device, else
 * the text on a phone (typing beats dragging boxes on a small screen) and the
 * slides everywhere else.
 */
export function preferredSongEditorMode(): SongEditorMode {
  try {
    const stored = localStorage.getItem(SONG_EDITOR_MODE_KEY)
    if (stored === 'slides' || stored === 'text') return stored
  } catch {
    // Storage unavailable (private mode): fall back to the screen size.
  }
  return window.matchMedia('(min-width: 768px)').matches ? 'slides' : 'text'
}
