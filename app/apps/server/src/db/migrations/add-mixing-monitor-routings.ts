import type { Database } from 'bun:sqlite'

/**
 * Adds monitor routings (`mixing_monitor_routings`); see db/schema/mixing.ts.
 * Idempotent.
 */
export function addMixingMonitorRoutings(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_monitor_routings (
      console_id TEXT NOT NULL,
      mix_key TEXT NOT NULL,
      mix TEXT NOT NULL,
      mixer_kind TEXT NOT NULL,
      label TEXT NOT NULL,
      usb_channels TEXT NOT NULL,
      requires TEXT NOT NULL,
      restore TEXT NOT NULL,
      group_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (console_id, mix_key)
    )
  `)
}
