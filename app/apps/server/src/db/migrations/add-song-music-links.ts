import { runOnce } from './runOnce'
import type { Database } from 'bun:sqlite'

/** Which song each music file plays, confirmed or refused by a person (CH-375). */
export function addSongMusicLinks(db: Database): void {
  runOnce(db, 'add_song_music_links', () => {
    db.run(`
      CREATE TABLE IF NOT EXISTS song_music_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        path TEXT NOT NULL,
        song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
        status TEXT NOT NULL,
        verse_times TEXT,
        repeats INTEGER,
        found_timing TEXT,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      )`)
    db.run(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_song_music_links_path_song ON song_music_links (path, song_id)',
    )
    db.run(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_song_music_links_confirmed ON song_music_links (path) WHERE status = 'confirmed'",
    )
    db.run(
      'CREATE INDEX IF NOT EXISTS idx_song_music_links_song ON song_music_links (song_id)',
    )
  })
}
