import { SHOWN_TO_READER } from './shownToReader'
import {
  CHAT_LIST_LIMIT,
  CHAT_RETENTION_MS,
  type ChatMessage,
  type ChatMessagePage,
} from './types'
import { getRawDatabase } from '../../db'

interface ChatMessageRow {
  id: number
  room_id: number
  sender_id: number | null
  sender_name: string
  guest: number
  text: string
  created_at: number
  proposal_id: string | null
}

/**
 * A room's messages of the last 30 days after `afterId` (all when 0),
 * oldest first: at most the newest 200; and the oldest one it keeps. Of
 * the proposals' cards, only those of `shownCards` (none for a guest).
 */
export function listChatMessages(
  roomId: number,
  afterId: number,
  shownCards: readonly string[],
  now = Date.now(),
): ChatMessagePage {
  const db = getRawDatabase()
  const since = now - CHAT_RETENTION_MS
  const cards = JSON.stringify(shownCards)
  const rows = db
    .query<ChatMessageRow, [number, number, number, string, number]>(
      `SELECT * FROM (
         SELECT id, room_id, sender_id, sender_name, guest, text, created_at,
                proposal_id
           FROM chat_messages
          WHERE room_id = ? AND id > ? AND created_at >= ?
            AND ${SHOWN_TO_READER}
          ORDER BY id DESC LIMIT ?
       ) ORDER BY id`,
    )
    .all(roomId, afterId, since, cards, CHAT_LIST_LIMIT)
  const oldest = db
    .query<{ id: number | null }, [number, number, string]>(
      `SELECT MIN(id) AS id FROM chat_messages
        WHERE room_id = ? AND created_at >= ? AND ${SHOWN_TO_READER}`,
    )
    .get(roomId, since, cards)
  return { data: rows.map(toChatMessage), oldestId: oldest?.id ?? null }
}

/** The proposals the cards show (of the last 30 days): a room's, or all. */
export function listChatProposalIds(
  roomId: number | null = null,
  now = Date.now(),
): string[] {
  return getRawDatabase()
    .query<{ proposal_id: string }, [number, number | null, number | null]>(
      `SELECT DISTINCT proposal_id FROM chat_messages
        WHERE created_at >= ? AND proposal_id IS NOT NULL
          AND (? IS NULL OR room_id = ?)`,
    )
    .all(now - CHAT_RETENTION_MS, roomId, roomId)
    .map((row) => row.proposal_id)
}

function toChatMessage(row: ChatMessageRow): ChatMessage {
  return {
    id: row.id,
    roomId: row.room_id,
    senderId: row.sender_id,
    senderName: row.sender_name,
    guest: row.guest === 1,
    text: row.text,
    createdAt: row.created_at,
    proposalId: row.proposal_id,
  }
}
