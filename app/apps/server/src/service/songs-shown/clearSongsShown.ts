import { getRawDatabase } from '../../db'

/** Empties the history of songs shown. Only a person asks for it. */
export function clearSongsShown(): void {
  getRawDatabase().run('DELETE FROM songs_shown')
}
