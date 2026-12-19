import type { Database } from 'bun:sqlite'

/**
 * Adds the agents' memories: their rows, the rows people removed and what
 * people wrote over the summary sections; see db/schema/mixing-memory.ts.
 * Idempotent.
 */
export function addMixingMemory(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_memory_rows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL,
      scope_key TEXT NOT NULL,
      section TEXT NOT NULL,
      position INTEGER NOT NULL,
      date TEXT NOT NULL,
      topic TEXT NOT NULL,
      text TEXT NOT NULL,
      author TEXT NOT NULL,
      agent_name TEXT,
      edited_on TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_memory_rows_scope ON mixing_memory_rows (scope, scope_key)',
  )
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_memory_removed (
      scope TEXT NOT NULL,
      scope_key TEXT NOT NULL,
      row_key TEXT NOT NULL,
      removed_at INTEGER NOT NULL,
      PRIMARY KEY (scope, scope_key, row_key)
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_memory_sections (
      scope TEXT NOT NULL,
      scope_key TEXT NOT NULL,
      heading TEXT NOT NULL,
      kind TEXT NOT NULL,
      text TEXT,
      notes TEXT NOT NULL,
      edited_on TEXT,
      data_hash TEXT,
      position INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (scope, scope_key, heading)
    )
  `)
}
