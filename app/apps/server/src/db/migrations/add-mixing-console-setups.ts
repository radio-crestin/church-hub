import type { Database } from 'bun:sqlite'

/** Adds console setups (`mixing_console_setups`); see db/schema/mixing-console-setups.ts. Idempotent. */
export function addMixingConsoleSetups(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_console_setups (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      status TEXT NOT NULL,
      console_kind TEXT NOT NULL,
      request TEXT NOT NULL,
      plan TEXT NOT NULL,
      settings TEXT NOT NULL,
      diff TEXT NOT NULL,
      skipped TEXT NOT NULL,
      before_lines TEXT,
      written TEXT,
      change_group_id TEXT,
      performers_before TEXT,
      stage_moves TEXT,
      created_by TEXT NOT NULL,
      requested_by TEXT,
      created_at INTEGER NOT NULL,
      applied_at INTEGER,
      undone_at INTEGER
    )
  `)
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_mixing_console_setups_room
    ON mixing_console_setups (room_id, created_at)
  `)
}
