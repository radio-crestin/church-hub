import { CHAT_LINK_PREFIX, type ChatLink } from './types'
import { getRawDatabase } from '../../db'
import { hashScreenLinkToken } from '../screen-links/hashScreenLinkToken'

interface ChatLinkRow {
  id: string
  room_id: number
  created_at: number
  expires_at: number
}

const COLUMNS = 'id, room_id, created_at, expires_at'

const toChatLink = (row: ChatLinkRow): ChatLink => ({
  id: row.id,
  roomId: row.room_id,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
})

/** A room's links that still stand, newest first. */
export function listChatLinks(roomId: number, now = Date.now()): ChatLink[] {
  return getRawDatabase()
    .query<ChatLinkRow, [number, number]>(
      `SELECT ${COLUMNS} FROM chat_links
        WHERE room_id = ? AND expires_at > ? ORDER BY created_at DESC`,
    )
    .all(roomId, now)
    .map(toChatLink)
}

/** The standing link a token opens, or null (not one, revoked, expired). */
export async function findChatLink(
  token: string,
  now = Date.now(),
): Promise<ChatLink | null> {
  if (!token.startsWith(CHAT_LINK_PREFIX)) return null
  const row = getRawDatabase()
    .query<ChatLinkRow, [string, number]>(
      `SELECT ${COLUMNS} FROM chat_links WHERE token_hash = ? AND expires_at > ?`,
    )
    .get(await hashScreenLinkToken(token), now)
  return row ? toChatLink(row) : null
}
