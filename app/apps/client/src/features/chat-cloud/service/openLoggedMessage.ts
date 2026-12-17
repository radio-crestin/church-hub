import {
  cloudChatEntryRefusal,
  openCloudChatEntry,
} from '@church-hub/chat-crypto'

import type { DeviceChatKeyRing } from '~/features/chat-keys'
import { createLogger } from '~/utils/logger'
import type { CloudChatEntry } from '../types'

const logger = createLogger('chat-cloud')

/** A message as the cloud log lists it. */
export interface LoggedChatMessage {
  seq: number
  messageId: string
  userId: string | null
  keyId: string
  ciphertext: string
  at: number
}

/**
 * A logged message decrypted: a message, a room's clear, or null (with a
 * warning) when this device lacks its key generation or it can't be read:
 * changed, moved from another church, message or generation, or not
 * from who the log says wrote it (cloudChatEntryRefusal). The sender is
 * who the backend says sent it; only the PC (no user) names someone else.
 */
export async function openLoggedMessage(
  logged: LoggedChatMessage,
  ring: DeviceChatKeyRing,
  churchId: string,
): Promise<CloudChatEntry | { clear: number; before: number } | null> {
  const key = ring.keys.find((candidate) => candidate.id === logged.keyId)
  if (!key) {
    logger.warn(`No chat key ${logged.keyId} for message seq ${logged.seq}`)
    return null
  }
  const payload = await openCloudChatEntry(logged, key.cryptoKey, {
    churchId,
    messageId: logged.messageId,
  }).catch((error: Error) => {
    logger.warn(
      `Chat message seq ${logged.seq} can't be read: ${error.message}`,
    )
    return null
  })
  if (!payload) return null
  const refusal = cloudChatEntryRefusal(payload, logged.userId)
  if (refusal) {
    logger.warn(`Chat message seq ${logged.seq} refused: ${refusal}`)
    return null
  }
  if (payload.kind === 'clear') {
    return { clear: payload.room, before: payload.before }
  }
  return {
    seq: logged.seq,
    room: payload.room,
    roomName: payload.roomName,
    text: payload.text,
    name: payload.name,
    sentAt: Math.min(payload.sentAt, logged.at),
    senderUuid: logged.userId ?? payload.sender ?? null,
    guest: logged.userId === null && payload.guest === true,
  }
}
