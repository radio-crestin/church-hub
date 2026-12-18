import type { Database } from 'bun:sqlite'

/** Adds the sound notes (`mixing_sound_notes`); see db/schema/mixing-sound-notes.ts. Idempotent. */
export function addMixingSoundNotes(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_sound_notes (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      text TEXT NOT NULL,
      why TEXT,
      event TEXT,
      author TEXT NOT NULL,
      agent_name TEXT,
      at INTEGER NOT NULL,
      strip TEXT,
      song_id INTEGER,
      performer_id TEXT,
      band_id TEXT,
      room_id TEXT,
      created_at INTEGER NOT NULL,
      edited_at INTEGER
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_sound_notes_at ON mixing_sound_notes (at)',
  )
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_sound_notes_strip ON mixing_sound_notes (strip)',
  )
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_sound_notes_song ON mixing_sound_notes (song_id)',
  )
}
