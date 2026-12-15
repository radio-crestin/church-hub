import type { Database } from 'bun:sqlite'

const hasColumn = (db: Database, table: string, column: string) =>
  db
    .query<{ name: string }, []>(`PRAGMA table_info(${table})`)
    .all()
    .some((row) => row.name === column)

/**
 * The chat's rooms, and the secret links that let someone without an
 * account write in one (only each token's SHA-256 is kept). Every message
 * belongs to a room: those sent before rooms existed go to the first one,
 * "General". Kept on this computer only, like the messages. Idempotent.
 */
export function addChatRooms(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS chat_rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS chat_links (
      id TEXT PRIMARY KEY,
      room_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    )
  `)
  if (!hasColumn(db, 'chat_messages', 'room_id')) {
    db.run('ALTER TABLE chat_messages ADD COLUMN room_id INTEGER')
  }
  if (!hasColumn(db, 'chat_messages', 'guest')) {
    db.run(
      'ALTER TABLE chat_messages ADD COLUMN guest INTEGER NOT NULL DEFAULT 0',
    )
  }
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_chat_messages_room ON chat_messages(room_id, id)',
  )
  db.run(
    `INSERT INTO chat_rooms (name, created_at)
     SELECT 'General', ? WHERE NOT EXISTS (SELECT 1 FROM chat_rooms)`,
    [Date.now()],
  )
  db.run(
    `UPDATE chat_messages SET room_id = (SELECT MIN(id) FROM chat_rooms)
      WHERE room_id IS NULL`,
  )
}
