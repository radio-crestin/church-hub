import type { Database } from 'bun:sqlite'

/**
 * Adds Mixing's playbooks (`mixing_playbooks`) and their runs
 * (`mixing_playbook_runs`); see db/schema/mixing-playbooks.ts. Idempotent.
 */
export function addMixingPlaybooks(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_playbooks (
      id TEXT PRIMARY KEY,
      markdown TEXT NOT NULL,
      builtin_base TEXT,
      author_kind TEXT NOT NULL,
      author_agent TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_playbook_runs (
      key TEXT PRIMARY KEY,
      agent TEXT,
      playbook_id TEXT NOT NULL,
      playbook_title TEXT NOT NULL,
      step INTEGER NOT NULL,
      total_steps INTEGER NOT NULL,
      step_title TEXT NOT NULL,
      status TEXT NOT NULL,
      note TEXT,
      updated_at INTEGER NOT NULL
    )
  `)
}
