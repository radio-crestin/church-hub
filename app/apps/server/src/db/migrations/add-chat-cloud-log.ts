import type { Database } from 'bun:sqlite'

const hasColumn = (db: Database, table: string, column: string) =>
  db
    .query<{ name: string }, []>(`PRAGMA table_info(${table})`)
    .all()
    .some((row) => row.name === column)

/**
 * The chat's bridge to the church's encrypted cloud log (CH-246): each
 * message's id there (`cloud_id`, given when it is first sent) and its
 * place once stored (`cloud_seq`; null: not sent yet), and the bridge's own
 * state (one row): how far it read, the seq of each room's last clear,
 * and the room clears still to send; and, for each key generation the PC
 * lacks, one log entry it couldn't read, which a key a device gives back
 * must open (chat_cloud_key_proofs).
 * Idempotent.
 */
export function addChatCloudLog(db: Database): void {
  if (!hasColumn(db, 'chat_messages', 'cloud_id')) {
    db.run('ALTER TABLE chat_messages ADD COLUMN cloud_id TEXT')
  }
  if (!hasColumn(db, 'chat_messages', 'cloud_seq')) {
    db.run('ALTER TABLE chat_messages ADD COLUMN cloud_seq INTEGER')
  }
  db.run(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_messages_cloud_id ON chat_messages(cloud_id)',
  )
  db.run(`
    CREATE TABLE IF NOT EXISTS chat_cloud_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      church_id TEXT NOT NULL,
      cursor INTEGER NOT NULL DEFAULT 0,
      room_clears TEXT NOT NULL DEFAULT '{}',
      pending_clears TEXT NOT NULL DEFAULT '[]'
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS chat_cloud_key_proofs (
      key_id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      ciphertext TEXT NOT NULL,
      by_pc INTEGER NOT NULL DEFAULT 0
    )
  `)
}
