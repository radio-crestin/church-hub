import type { Database } from 'bun:sqlite'

/**
 * Adds Host FX slots (`mixing_hostfx_slots`); see db/schema/mixing.ts.
 * Idempotent.
 */
export function addMixingHostFxSlots(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_hostfx_slots (
      console_id TEXT NOT NULL,
      slot_id TEXT NOT NULL,
      name TEXT NOT NULL,
      label TEXT NOT NULL,
      kind TEXT NOT NULL,
      mixer_kind TEXT NOT NULL,
      request TEXT NOT NULL,
      requires TEXT NOT NULL,
      engine TEXT NOT NULL,
      restore TEXT NOT NULL,
      notes TEXT NOT NULL,
      group_id TEXT,
      ping_group_id TEXT,
      chain TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (console_id, slot_id)
    )
  `)
}
