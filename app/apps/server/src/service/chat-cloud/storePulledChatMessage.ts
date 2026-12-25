import type { CloudChatPayload } from '@church-hub/chat-crypto'

import { findChatRoom, upsertChatMessage } from '../chat'
import { idByUuid } from '../sync/records/idByUuid'
import { getUserById } from '../users'

/** A message of the log as the backend lists it. */
export interface LoggedChatMessage {
  seq: number
  messageId: string
  /** The sender's cloud user id, as the backend knows it from their token; null: a PC. */
  userId: string | null
  keyId: string
  ciphertext: string
  at: number
}

/**
 * Keeps a message read from the log: in its room, unless the room is gone
 * or cleared after it. The sender is who the backend says sent it (a
 * phone can't write as someone else); a PC's message names its own. Its
 * time is when it was sent, never later than the log stored it.
 * Whether it was kept.
 */
export function storePulledChatMessage(
  logged: LoggedChatMessage,
  payload: Extract<CloudChatPayload, { kind: 'message' }>,
  clearedAt: number | undefined,
): boolean {
  if (clearedAt !== undefined && logged.seq <= clearedAt) return false
  if (!findChatRoom(payload.room)) return false
  const senderUuid = logged.userId ?? payload.sender ?? null
  const senderId = senderUuid ? idByUuid('users', senderUuid) : null
  upsertChatMessage({
    roomId: payload.room,
    senderId,
    senderName:
      (senderId !== null && getUserById(senderId)?.name) || payload.name,
    guest: logged.userId === null && payload.guest === true,
    text: payload.text,
    senderDevice: payload.device ?? null,
    fromCloud: {
      createdAt: Math.min(payload.sentAt, logged.at),
      cloudId: logged.messageId,
      cloudSeq: logged.seq,
    },
  })
  return true
}
