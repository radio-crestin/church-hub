import type { Database } from 'bun:sqlite'

/**
 * Adds the Sunday marks of playbook steps (`mixing_playbook_marks`: done or
 * skipped, per day) and the agent session behind each playbook run
 * (`mixing_playbook_runs.session_id`); see db/schema/mixing-playbooks.ts.
 * Idempotent.
 */
export function addMixingPlaybookMarks(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_playbook_marks (
      day TEXT NOT NULL,
      playbook_id TEXT NOT NULL,
      step INTEGER NOT NULL,
      state TEXT NOT NULL,
      by_agent TEXT,
      by_user_id INTEGER,
      note TEXT,
      marked_at INTEGER NOT NULL,
      PRIMARY KEY (day, playbook_id, step)
    )
  `)
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_playbook_runs)')
    .all()
  if (!columns.some((column) => column.name === 'session_id')) {
    db.run('ALTER TABLE mixing_playbook_runs ADD COLUMN session_id TEXT')
  }
}
