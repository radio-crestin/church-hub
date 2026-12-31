import type { Database } from 'bun:sqlite'

/**
 * Adds the `songs_shown` table: one row for each time a song went on the
 * screens. The song is named by its uuid and title, with no link to its row,
 * so a song deleted or downloaded again never takes its history along.
 *
 * It starts with what the library already knew: when each song was shown
 * last. Earlier showings were only ever counted, so they have no date.
 */
export function addSongsShown(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS songs_shown (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      song_uuid TEXT NOT NULL,
      title TEXT NOT NULL,
      shown_at INTEGER NOT NULL
    )
  `)
  db.run(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_songs_shown_once ON songs_shown (shown_at, song_uuid)',
  )
  db.run(`
    INSERT OR IGNORE INTO songs_shown (song_uuid, title, shown_at)
      SELECT uuid, title, last_presented_at FROM songs
      WHERE last_presented_at IS NOT NULL
      ORDER BY last_presented_at
  `)
}
