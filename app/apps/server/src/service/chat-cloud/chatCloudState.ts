import { getRawDatabase } from '../../db'

/** The bridge's state for the church it is linked to. */
export interface ChatCloudState {
  churchId: string
  /** The last seq read from the log. */
  cursor: number
  /** Each room's last clear, by the seq it reaches. */
  roomClears: Record<string, number>
  /** Room clears made here and not sent yet. */
  pendingClears: {
    room: number
    before: number
    sentAt: number
    messageId: string
  }[]
}

interface StateRow {
  church_id: string
  cursor: number
  room_clears: string
  pending_clears: string
}

/**
 * The bridge's state for `churchId`. Linked to another church since (or
 * never): it starts over, and every message kept here goes to the new log.
 */
export function readChatCloudState(churchId: string): ChatCloudState {
  const db = getRawDatabase()
  const row = db
    .query<StateRow, []>('SELECT * FROM chat_cloud_state WHERE id = 1')
    .get()
  if (row?.church_id === churchId) {
    return {
      churchId,
      cursor: row.cursor,
      roomClears: JSON.parse(row.room_clears),
      pendingClears: JSON.parse(row.pending_clears),
    }
  }
  const fresh: ChatCloudState = {
    churchId,
    cursor: 0,
    roomClears: {},
    pendingClears: [],
  }
  db.transaction(() => {
    db.run('UPDATE chat_messages SET cloud_id = NULL, cloud_seq = NULL')
    upsertChatCloudState(fresh)
  })()
  return fresh
}

/**
 * Saves how far the bridge read and the rooms' clears. The clears still to
 * send are kept apart (upsertPendingChatClears), as a request adds them
 * while the bridge runs.
 */
export function upsertChatCloudState(state: ChatCloudState): void {
  getRawDatabase()
    .query(
      `INSERT INTO chat_cloud_state (id, church_id, cursor, room_clears, pending_clears)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET church_id = excluded.church_id,
         cursor = excluded.cursor, room_clears = excluded.room_clears`,
    )
    .run(
      state.churchId,
      state.cursor,
      JSON.stringify(state.roomClears),
      JSON.stringify(state.pendingClears),
    )
}

/** Changes the room clears still to send (read and written at once). */
export function upsertPendingChatClears(
  change: (
    clears: ChatCloudState['pendingClears'],
  ) => ChatCloudState['pendingClears'],
): void {
  const db = getRawDatabase()
  db.transaction(() => {
    const row = db
      .query<{ pending_clears: string }, []>(
        'SELECT pending_clears FROM chat_cloud_state WHERE id = 1',
      )
      .get()
    if (!row) return
    db.query('UPDATE chat_cloud_state SET pending_clears = ? WHERE id = 1').run(
      JSON.stringify(change(JSON.parse(row.pending_clears))),
    )
  })()
}
