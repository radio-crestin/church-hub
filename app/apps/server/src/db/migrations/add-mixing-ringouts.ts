import type { Database } from 'bun:sqlite'

/**
 * Adds the ring-outs (`mixing_ringouts`); see db/schema/mixing.ts.
 * Idempotent.
 */
export function addMixingRingouts(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_ringouts (
      id TEXT PRIMARY KEY,
      console_id TEXT,
      console_name TEXT NOT NULL,
      room_id TEXT NOT NULL,
      mic_channel INTEGER NOT NULL,
      into_target TEXT NOT NULL,
      raise TEXT NOT NULL,
      group_id TEXT NOT NULL,
      backup_id INTEGER,
      by TEXT NOT NULL,
      result TEXT,
      started_at INTEGER NOT NULL,
      finished_at INTEGER,
      undone_at INTEGER
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_ringouts_room ON mixing_ringouts (room_id, started_at)',
  )
}
