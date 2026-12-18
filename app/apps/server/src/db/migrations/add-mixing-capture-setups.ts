import type { Database } from 'bun:sqlite'

/** Adds the measurement mics' capture setups (`mixing_capture_setups`); see db/schema/mixing-capture-setups.ts. Idempotent. */
export function addMixingCaptureSetups(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_capture_setups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      previous_names TEXT NOT NULL,
      mic TEXT NOT NULL,
      calibration TEXT,
      route TEXT NOT NULL,
      mixer TEXT,
      computer TEXT NOT NULL,
      interface_notes TEXT,
      last_level_check TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
}
