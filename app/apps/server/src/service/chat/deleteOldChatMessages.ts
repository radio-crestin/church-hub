import { CHAT_RETENTION_MS } from './types'
import { getRawDatabase } from '../../db'

/** Messages older than the 30 days they are kept; how many went. */
export function deleteOldChatMessages(now = Date.now()): number {
  return getRawDatabase()
    .query('DELETE FROM chat_messages WHERE created_at < ?')
    .run(now - CHAT_RETENTION_MS).changes
}
