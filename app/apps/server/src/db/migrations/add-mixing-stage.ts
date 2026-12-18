import type { Database } from 'bun:sqlite'

/** Adds a room's stage (`mixing_stages`); see db/schema/mixing-stage.ts. Idempotent. */
export function addMixingStage(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_stages (
      room_id TEXT PRIMARY KEY,
      mics TEXT NOT NULL,
      sources TEXT NOT NULL,
      performers TEXT NOT NULL,
      singer_changes TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
}
