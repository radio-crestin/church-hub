import { openCloudChatEntry } from '@church-hub/chat-crypto'

import type { DeviceChatKeyRing } from '~/features/chat-keys'
import type { CloudChatEntry } from '../types'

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
 * A logged message decrypted: a message, a room's clear, or null when this
 * device lacks its key generation or it can't be read. The sender is who
 * the backend says sent it; only the PC (no user) names someone else.
 */
export async function openLoggedMessage(
  logged: LoggedChatMessage,
  ring: DeviceChatKeyRing,
  churchId: string,
): Promise<CloudChatEntry | { clear: number } | null> {
  const key = ring.keys.find((candidate) => candidate.id === logged.keyId)
  if (!key) return null
  const payload = await openCloudChatEntry(logged, key.cryptoKey, {
    churchId,
    messageId: logged.messageId,
  }).catch(() => null)
  if (!payload) return null
  if (payload.kind === 'clear') return { clear: payload.room }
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
