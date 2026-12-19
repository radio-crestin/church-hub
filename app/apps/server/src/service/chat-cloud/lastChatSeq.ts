import { getRawDatabase } from '../../db'

/**
 * The last seq of the cloud chat log this PC knows: read from it, or given
 * to a message sent from here. A clear reaches up to it, so one listed
 * again later drops nothing written since.
 */
export function lastChatSeq(): number {
  const row = getRawDatabase()
    .query<{ seq: number | null }, []>(
      `SELECT MAX(
         COALESCE((SELECT cursor FROM chat_cloud_state WHERE id = 1), 0),
         COALESCE((SELECT MAX(cloud_seq) FROM chat_messages), 0)
       ) AS seq`,
    )
    .get()
  return row?.seq ?? 0
}
