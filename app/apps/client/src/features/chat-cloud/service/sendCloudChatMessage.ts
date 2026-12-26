import type { ChatMessage } from '~/features/chat/types'
import { chatDeviceId } from '~/features/chat/utils/chatDeviceId'
import { readCachedChatRooms } from './cachedChatRooms'
import { upsertChatOutbox } from './chatOutbox'
import {
  cloudChatChanged,
  readCloudChat,
  wakeCloudChat,
} from './cloudChatStore'
import { listCloudChatMessages } from './listCloudChatMessages'

/**
 * Writes a message with the PC off: into this device's outbox, sent to the
 * log at once or as soon as it is back online. The message as it shows now.
 */
export function sendCloudChatMessage(
  roomId: number,
  text: string,
): ChatMessage {
  const { target, entries } = readCloudChat()
  if (!target) throw new Error('No cloud chat on this device')
  const roomName =
    entries.findLast((entry) => entry.room === roomId)?.roomName ??
    readCachedChatRooms(target.churchId).find((room) => room.id === roomId)
      ?.name ??
    ''
  upsertChatOutbox(target.churchId, (items) => [
    ...items,
    {
      messageId: crypto.randomUUID(),
      room: roomId,
      roomName,
      text,
      name: target.userName,
      sentAt: Date.now(),
      device: chatDeviceId(),
    },
  ])
  cloudChatChanged()
  wakeCloudChat()
  return listCloudChatMessages(roomId).at(-1) as ChatMessage
}
