import type { Database } from 'bun:sqlite'

const hasColumn = (db: Database, table: string, column: string) =>
  db
    .query<{ name: string }, []>(`PRAGMA table_info(${table})`)
    .all()
    .some((row) => row.name === column)

/**
 * A chat message may be a proposal's card: `proposal_id` points at it, and
 * the card reads the proposal's state from the proposals table. Idempotent.
 */
export function addChatProposalCards(db: Database): void {
  if (!hasColumn(db, 'chat_messages', 'proposal_id')) {
    db.run('ALTER TABLE chat_messages ADD COLUMN proposal_id TEXT')
  }
}
