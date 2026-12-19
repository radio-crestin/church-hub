import type { Database } from 'bun:sqlite'

/**
 * Adds each user's own chord versions of a song (`chord_versions`) and the
 * version each user last picked per song (`user_chord_choices`, a null version
 * being the song's default chords in `song_slides.chords`). Runs before
 * add_sync, which gives both their sync triggers. Idempotent.
 */
export function addChordVersions(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS chord_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL DEFAULT '',
      song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
      owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slides TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_chord_versions_song ON chord_versions (song_id)',
  )
  db.run(`
    CREATE TABLE IF NOT EXISTS user_chord_choices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT NOT NULL DEFAULT '',
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
      chord_version_id INTEGER REFERENCES chord_versions(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    )
  `)
  db.run(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_user_chord_choices_user_song ON user_chord_choices (user_id, song_id)',
  )
}
