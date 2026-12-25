import type { Database } from 'bun:sqlite'

/**
 * The device a chat message was sent from (a random id of its own), so a
 * person's other devices are told of it (CH-392). Null: sent before this, or
 * by a page that names none. Idempotent.
 */
export function addChatSenderDevice(db: Database): void {
  const known = db
    .query<{ name: string }, []>('PRAGMA table_info(chat_messages)')
    .all()
    .some((column) => column.name === 'sender_device')
  if (!known) db.run('ALTER TABLE chat_messages ADD COLUMN sender_device TEXT')
}
