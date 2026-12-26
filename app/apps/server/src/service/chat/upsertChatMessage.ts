import type { ChatMessage } from './types'
import { getRawDatabase } from '../../db'
import { wakeChatCloudBridge } from '../chat-cloud/wakeChatCloudBridge'

export type ChatMessageInput = Omit<
  ChatMessage,
  'id' | 'createdAt' | 'proposalId'
> & {
  proposalId?: string | null
  /** The device it was sent from; null: unknown (a card, a guest, an older page). */
  senderDevice?: string | null
  /** A message read from the cloud log: when it was sent, and its id and seq there. */
  fromCloud?: { createdAt: number; cloudId: string; cloudSeq: number }
}

/**
 * Adds a message to its room, dated now (or when it was sent, from the
 * cloud log). One written here wakes the cloud bridge, which sends it.
 */
export function upsertChatMessage({
  proposalId = null,
  senderDevice = null,
  fromCloud,
  ...input
}: ChatMessageInput): ChatMessage {
  const createdAt = fromCloud?.createdAt ?? Date.now()
  const { lastInsertRowid } = getRawDatabase()
    .query(
      `INSERT INTO chat_messages
         (room_id, sender_id, sender_name, guest, text, created_at, proposal_id,
          sender_device, cloud_id, cloud_seq)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.roomId,
      input.senderId,
      input.senderName,
      input.guest ? 1 : 0,
      input.text,
      createdAt,
      proposalId,
      senderDevice,
      fromCloud?.cloudId ?? null,
      fromCloud?.cloudSeq ?? null,
    )
  if (!fromCloud && proposalId === null) wakeChatCloudBridge()
  return { id: Number(lastInsertRowid), ...input, createdAt, proposalId }
}
