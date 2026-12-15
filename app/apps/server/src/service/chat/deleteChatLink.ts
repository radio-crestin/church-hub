import { getRawDatabase } from '../../db'

/** Revokes a link: its guests are refused from their next request. */
export function deleteChatLink(id: string): boolean {
  return (
    getRawDatabase().query('DELETE FROM chat_links WHERE id = ?').run(id)
      .changes > 0
  )
}

/** Drops the links past their 30 days; how many. */
export function deleteExpiredChatLinks(now = Date.now()): number {
  return getRawDatabase()
    .query('DELETE FROM chat_links WHERE expires_at <= ?')
    .run(now).changes
}
