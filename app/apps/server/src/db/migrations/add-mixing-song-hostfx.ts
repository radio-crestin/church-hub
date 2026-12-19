import type { Database } from 'bun:sqlite'

/**
 * Adds the Host FX saved with songs (`mixing_song_hostfx`); see
 * db/schema/mixing.ts. Idempotent.
 */
export function addMixingSongHostFx(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_song_hostfx (
      song_id TEXT PRIMARY KEY,
      slots TEXT NOT NULL,
      saved_at INTEGER NOT NULL
    )
  `)
}
