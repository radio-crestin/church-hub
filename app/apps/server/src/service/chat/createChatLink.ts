import { CHAT_LINK_PREFIX, CHAT_LINK_TTL_MS, type ChatLink } from './types'
import { getRawDatabase } from '../../db'
import { hashScreenLinkToken } from '../screen-links/hashScreenLinkToken'
import { toBase64Url } from '../screen-links/toBase64Url'

/**
 * A new secret link to a room, as screen links are made: its token (128
 * random bits) is shown once, in the link; only its SHA-256 is kept. It
 * stands 30 days, unless revoked before.
 */
export async function createChatLink(
  roomId: number,
): Promise<ChatLink & { token: string }> {
  const token = `${CHAT_LINK_PREFIX}${toBase64Url(crypto.getRandomValues(new Uint8Array(16)))}`
  const createdAt = Date.now()
  const link: ChatLink = {
    id: crypto.randomUUID(),
    roomId,
    createdAt,
    expiresAt: createdAt + CHAT_LINK_TTL_MS,
  }
  getRawDatabase()
    .query(
      `INSERT INTO chat_links (id, room_id, token_hash, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(
      link.id,
      roomId,
      await hashScreenLinkToken(token),
      createdAt,
      link.expiresAt,
    )
  return { ...link, token }
}
