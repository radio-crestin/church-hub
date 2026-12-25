import { SHOWN_TO_READER } from './shownToReader'
import { CHAT_RETENTION_MS, type ChatRoom } from './types'
import { getRawDatabase } from '../../db'

/** Without a read mark yet (a new device), only this recent counts as unread. */
const FRESH_MS = 12 * 60 * 60 * 1000
/** The newest message's text, as far as a room list or a notification shows it. */
const PREVIEW_LENGTH = 120

interface ChatRoomRow {
  id: number
  name: string
  created_at: number
  last_id: number | null
  last_sender_id: number | null
  last_sender_name: string | null
  last_guest: number | null
  last_text: string | null
  last_created_at: number | null
  last_proposal_id: string | null
  last_own: number | null
}

/**
 * The reader's own message, sent from the device that asks (?1 the reader,
 * ?2 the device); one whose device isn't known is theirs on every device.
 */
const OWN = `(guest = 0 AND sender_id IS ?1
  AND (sender_device IS NULL OR ?2 IS NULL OR sender_device = ?2))`

/** Who reads the list: what they sent from this device is never unread on it. */
export interface ChatReader {
  /** Null: this computer's own app. */
  userId: number | null
  /** The device that asks; null: a page that names none. */
  device: string | null
  /** The last message read in each room on this device, by room id. */
  marks: ReadonlyMap<number, number>
  /** The proposals whose cards the reader may see; the others never count. */
  shownCards: readonly string[]
}

const toRoom = (row: ChatRoomRow): Omit<ChatRoom, 'unread'> => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at,
  last:
    row.last_id === null || row.last_created_at === null
      ? null
      : {
          id: row.last_id,
          senderId: row.last_sender_id,
          senderName: row.last_sender_name ?? '',
          guest: row.last_guest === 1,
          text: (row.last_text ?? '').slice(0, PREVIEW_LENGTH),
          createdAt: row.last_created_at,
          proposalId: row.last_proposal_id,
          own: row.last_own === 1,
        },
})

/**
 * Every room, oldest first, each with its newest message and how many
 * messages the reader hasn't read (those sent from this device never count):
 * after its mark, or, with no mark, from the last 12 hours. A card the reader
 * may not see is not there for them.
 */
export function listChatRooms(
  reader: ChatReader = {
    userId: null,
    device: null,
    marks: new Map(),
    shownCards: [],
  },
  now = Date.now(),
): ChatRoom[] {
  const db = getRawDatabase()
  const cards = JSON.stringify(reader.shownCards)
  const rows = db
    .query<ChatRoomRow, [number | null, string | null, string]>(
      `SELECT ${OWN} AS last_own, r.id, r.name, r.created_at,
              m.id AS last_id, m.sender_id AS last_sender_id,
              m.sender_name AS last_sender_name, m.guest AS last_guest,
              m.text AS last_text, m.created_at AS last_created_at,
              m.proposal_id AS last_proposal_id
         FROM chat_rooms r
         LEFT JOIN chat_messages m ON m.id =
           (SELECT MAX(id) FROM chat_messages
             WHERE room_id = r.id AND ${SHOWN_TO_READER})
        ORDER BY r.id`,
    )
    .all(reader.userId, reader.device, cards)
  const countUnread = db.query<
    { n: number },
    [number | null, string | null, number, number, number, number, string]
  >(
    `SELECT COUNT(*) AS n FROM chat_messages
      WHERE NOT ${OWN} AND room_id = ? AND created_at >= ?
        AND id > ? AND created_at > ? AND ${SHOWN_TO_READER}`,
  )
  return rows.map((row) => {
    const mark = reader.marks.get(row.id)
    const unread =
      row.last_id === null
        ? 0
        : (countUnread.get(
            reader.userId,
            reader.device,
            row.id,
            now - CHAT_RETENTION_MS,
            mark ?? 0,
            mark === undefined ? now - FRESH_MS : 0,
            cards,
          )?.n ?? 0)
    return { ...toRoom(row), unread }
  })
}

/** The room with that id (its name), or null. */
export function findChatRoom(id: number): { id: number; name: string } | null {
  return (
    getRawDatabase()
      .query<{ id: number; name: string }, [number]>(
        'SELECT id, name FROM chat_rooms WHERE id = ?',
      )
      .get(id) ?? null
  )
}
