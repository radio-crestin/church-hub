import type { Database } from 'bun:sqlite'

/**
 * Changes the worship team proposes to a program (add, remove, move or swap
 * an item, a song's key) and the answer of a worship team lead or an admin,
 * kept 30 days on this computer, never synced. `change` is the
 * ProgramChange as JSON. Idempotent.
 */
export function addProgramProposals(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS program_proposals (
      id TEXT PRIMARY KEY,
      schedule_id INTEGER NOT NULL,
      change TEXT NOT NULL,
      note TEXT,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      state TEXT NOT NULL,
      reason TEXT,
      created_at INTEGER NOT NULL,
      decided_at INTEGER,
      decided_by TEXT
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_program_proposals_schedule ON program_proposals(schedule_id, state)',
  )
}
