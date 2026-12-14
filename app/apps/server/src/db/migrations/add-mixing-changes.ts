import type { Database } from 'bun:sqlite'

/**
 * Adds Mixing's change log (`mixing_changes`) and the operator's locks
 * (`mixing_locks`); see db/schema/mixing.ts. Idempotent.
 */
export function addMixingChanges(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_changes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id TEXT NOT NULL,
      source TEXT NOT NULL,
      reason TEXT,
      param_key TEXT NOT NULL,
      value TEXT NOT NULL,
      before_value TEXT,
      after_value TEXT,
      status TEXT NOT NULL,
      skip_reason TEXT,
      undo_of INTEGER,
      user_id INTEGER,
      user_name TEXT,
      created_at INTEGER NOT NULL
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_changes_group ON mixing_changes (group_id)',
  )
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_changes_undo_of ON mixing_changes (undo_of)',
  )
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_locks (
      param_key TEXT PRIMARY KEY,
      target TEXT NOT NULL,
      param TEXT NOT NULL,
      locked_at INTEGER NOT NULL
    )
  `)
}
