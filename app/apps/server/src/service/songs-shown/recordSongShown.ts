import { getRawDatabase } from '../../db'

/**
 * A song shown again within this long, with no other in between, is still the
 * same showing: hidden and brought back, or started over. Later it is another
 * service. As long as a sitting of the Bible history (getLastSessionItems).
 */
const SAME_SHOWING_SECONDS = 3 * 60 * 60

/** Whether the song, on the screens at `shownAt` (epoch seconds), is there for another showing than its last. */
export function isAnotherShowing(songId: number, shownAt: number): boolean {
  const last = getRawDatabase()
    .query<{ song_id: number | null; shown_at: number }, []>(
      `SELECT songs.id AS song_id, shown_at FROM songs_shown
       LEFT JOIN songs ON songs.uuid = song_uuid
       ORDER BY shown_at DESC, songs_shown.id DESC LIMIT 1`,
    )
    .get()
  return (
    last?.song_id !== songId || shownAt - last.shown_at >= SAME_SHOWING_SECONDS
  )
}

/** Adds the song to the history of songs shown (`shownAt`: epoch seconds). */
export function recordSongShown(songId: number, shownAt: number): void {
  if (!isAnotherShowing(songId, shownAt)) return
  getRawDatabase()
    .query(
      `INSERT OR IGNORE INTO songs_shown (song_uuid, title, shown_at)
       SELECT uuid, title, ? FROM songs WHERE id = ?`,
    )
    .run(shownAt, songId)
}
