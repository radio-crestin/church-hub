import type { Database } from 'bun:sqlite'

/**
 * Adds the Listen kept per console (`mixing_listens`); see db/schema/mixing.ts.
 * Idempotent.
 */
export function addMixingListens(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_listens (
      console_id TEXT PRIMARY KEY,
      id TEXT NOT NULL,
      strip TEXT NOT NULL,
      label TEXT NOT NULL,
      solo_switch INTEGER NOT NULL,
      mode TEXT,
      mode_address TEXT,
      since INTEGER NOT NULL,
      by TEXT NOT NULL,
      saved TEXT NOT NULL
    )
  `)
}
