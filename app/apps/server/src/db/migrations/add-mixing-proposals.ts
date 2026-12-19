import type { Database } from 'bun:sqlite'

/**
 * Agents' proposals (CH-325): mix changes an agent proposes and a person
 * applies or dismisses, each for one mixer. This computer's, like its
 * change log: never synced. Idempotent.
 */
export function addMixingProposals(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_proposals (
      id TEXT PRIMARY KEY,
      agent TEXT,
      session_id TEXT,
      reason TEXT NOT NULL,
      evidence TEXT,
      mixer_kind TEXT NOT NULL,
      mixer_id TEXT NOT NULL,
      changes TEXT NOT NULL,
      status TEXT NOT NULL,
      group_id TEXT,
      snapshot_id INTEGER,
      skipped INTEGER NOT NULL DEFAULT 0,
      playbook_id TEXT,
      step INTEGER,
      created_at INTEGER NOT NULL,
      decided_at INTEGER,
      decided_by INTEGER
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mixing_proposals_status ON mixing_proposals (status, created_at)',
  )
}
