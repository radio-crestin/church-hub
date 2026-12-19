import type { Database } from 'bun:sqlite'

/**
 * Adds the pages agents show in Mixing (`mixing_pages`); see
 * db/schema/mixing-pages.ts. Idempotent.
 */
export function addMixingPages(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_pages (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      kind TEXT NOT NULL,
      source TEXT NOT NULL,
      data TEXT,
      kit INTEGER NOT NULL DEFAULT 1,
      version INTEGER NOT NULL,
      errors TEXT NOT NULL DEFAULT '[]',
      live TEXT,
      author_kind TEXT NOT NULL,
      agent_name TEXT,
      shown_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_pages_updated ON mixing_pages (updated_at)',
  )
}
