import type { Database } from 'bun:sqlite'

/**
 * What the worship team proposes to the control room (a song, a slide, a
 * passage) and the operator's answer, kept one service day on this
 * computer, never synced. `target` is the ProposalTarget as JSON. Idempotent.
 */
export function addProposals(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS proposals (
      id TEXT PRIMARY KEY,
      target TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT,
      note TEXT,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      state TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      decided_at INTEGER,
      decided_by TEXT
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_proposals_created_at ON proposals(created_at)',
  )
}
