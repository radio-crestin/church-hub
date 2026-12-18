import type { Database } from 'bun:sqlite'

/** Adds the performer book; see db/schema/mixing-performers.ts. Idempotent. */
export function addMixingPerformers(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_performers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      user_id INTEGER,
      voice TEXT NOT NULL,
      monitor TEXT NOT NULL,
      notes TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_performer_settings (
      id TEXT PRIMARY KEY,
      performer_id TEXT NOT NULL,
      channel INTEGER NOT NULL,
      room_id TEXT,
      band_id TEXT,
      band_song_id TEXT,
      summary TEXT NOT NULL,
      lines TEXT NOT NULL,
      why TEXT,
      saved_at INTEGER NOT NULL
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_performer_settings_performer ON mixing_performer_settings (performer_id)',
  )
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_bands (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      target TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_band_members (
      band_id TEXT NOT NULL,
      performer_id TEXT NOT NULL,
      PRIMARY KEY (band_id, performer_id)
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_band_songs (
      id TEXT NOT NULL,
      band_id TEXT NOT NULL,
      song_id INTEGER,
      name TEXT,
      song_key TEXT,
      tempo_bpm INTEGER,
      target TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (band_id, id)
    )
  `)
  db.run(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_mixing_band_songs_song ON mixing_band_songs (band_id, song_id)',
  )
  const noteColumns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_sound_notes)')
    .all()
  if (!noteColumns.some((column) => column.name === 'band_song_id'))
    db.run('ALTER TABLE mixing_sound_notes ADD COLUMN band_song_id TEXT')
}
