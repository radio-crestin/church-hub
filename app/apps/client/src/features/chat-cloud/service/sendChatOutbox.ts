import { sealCloudChatEntry } from '@church-hub/chat-crypto'

import type { DeviceChatKeyRing } from '~/features/chat-keys'
import { createLogger } from '~/utils/logger'
import { readChatOutbox, upsertChatOutbox } from './chatOutbox'
import { cloudChatRequest } from './cloudChatRequest'
import type { CloudChatTarget } from '../types'

const logger = createLogger('chat-cloud')

/**
 * Sends what waits in the outbox to the church's cloud chat log, oldest
 * first, sealed with this device's current key; false when the log can't
 * take it now. A message sent twice is there once (its messageId).
 */
export async function sendChatOutbox(
  target: CloudChatTarget,
  ring: DeviceChatKeyRing,
): Promise<boolean> {
  const current = ring.keys.find((key) => key.id === ring.current)
  if (!current) return false
  for (const item of readChatOutbox(target.churchId)) {
    const sealed = await sealCloudChatEntry(
      {
        v: 1,
        kind: 'message',
        room: item.room,
        roomName: item.roomName,
        text: item.text,
        name: item.name,
        sentAt: item.sentAt,
        sender: target.userUuid,
        device: item.device,
      },
      current,
      { churchId: target.churchId, messageId: item.messageId },
    )
    const { status } = await cloudChatRequest(target, 'POST', '', {
      body: { messageId: item.messageId, ...sealed },
    })
    if (status !== 200 && status !== 201 && status !== 400) return false
    if (status === 400) {
      logger.warn(`The chat log refused message ${item.messageId} for good`)
    }
    // Taken (or refused for good: it would block every message after it).
    upsertChatOutbox(target.churchId, (items) =>
      items.filter((kept) => kept.messageId !== item.messageId),
    )
  }
  return true
}
