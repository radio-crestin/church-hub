import type { Database } from 'bun:sqlite'

/**
 * The church's chat between the worship team and the control room, kept 30
 * days on this computer (never synced). `sender_name` is the sender's name
 * when sent. Idempotent.
 */
export function addChatMessages(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER,
      sender_name TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at)',
  )
}
