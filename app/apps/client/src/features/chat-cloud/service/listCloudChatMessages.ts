import type { ChatMessage } from '~/features/chat/types'
import { readChatOutbox } from './chatOutbox'
import { readCloudChat } from './cloudChatStore'
import { senderIdOf } from '../utils/senderIdOf'

/** Ids of messages not sent yet start here, after every seq the log will reach. */
const PENDING_ID = 2 ** 50

/**
 * A room's messages with the PC off: those of the log after the room's
 * last clear, then this device's outbox (`pending`), oldest first.
 */
export function listCloudChatMessages(roomId: number): ChatMessage[] {
  const { target, entries } = readCloudChat()
  if (!target) return []
  const logged = entries
    .filter((entry) => entry.room === roomId)
    .map(
      (entry): ChatMessage => ({
        id: entry.seq,
        roomId,
        senderId: senderIdOf(entry.senderUuid),
        senderUuid: entry.senderUuid,
        senderDevice: entry.device,
        senderName: entry.name,
        guest: entry.guest,
        text: entry.text,
        createdAt: entry.sentAt,
        proposalId: null,
      }),
    )
  const pending = readChatOutbox(target.churchId)
    .map((item, index) => ({ item, id: PENDING_ID + index }))
    .filter(({ item }) => item.room === roomId)
    .map(
      ({ item, id }): ChatMessage => ({
        id,
        roomId,
        senderId: senderIdOf(target.userUuid),
        senderUuid: target.userUuid,
        senderName: item.name,
        guest: false,
        text: item.text,
        createdAt: item.sentAt,
        proposalId: null,
        pending: true,
      }),
    )
  return [...logged, ...pending]
}
