import { getRawDatabase } from '../../db'

/**
 * A song shown again within this long, with no other in between, is still the
 * same showing: hidden and brought back, or started over. Later it is another
 * service. As long as a sitting of the Bible history (getLastSessionItems).
 */
const SAME_SHOWING_SECONDS = 3 * 60 * 60

/** Adds the song to the history of songs shown (`shownAt`: epoch seconds). */
export function recordSongShown(songId: number, shownAt: number): void {
  const db = getRawDatabase()
  const song = db
    .query<{ uuid: string; title: string }, [number]>(
      'SELECT uuid, title FROM songs WHERE id = ?',
    )
    .get(songId)
  if (!song) return
  const last = db
    .query<{ song_uuid: string; shown_at: number }, []>(
      'SELECT song_uuid, shown_at FROM songs_shown ORDER BY shown_at DESC, id DESC LIMIT 1',
    )
    .get()
  if (
    last?.song_uuid === song.uuid &&
    shownAt - last.shown_at < SAME_SHOWING_SECONDS
  ) {
    return
  }
  db.query(
    'INSERT OR IGNORE INTO songs_shown (song_uuid, title, shown_at) VALUES (?, ?, ?)',
  ).run(song.uuid, song.title, shownAt)
}
