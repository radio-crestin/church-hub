import type { CloudChatPayload } from '@church-hub/chat-crypto'

import { type AppendOutcome, appendToChatLog } from './appendToChatLog'
import {
  type ChatCloudState,
  readChatCloudState,
  upsertChatCloudState,
  upsertPendingChatClears,
} from './chatCloudState'
import { CHAT_CLOUD_PUSH_BATCH } from './constants'
import {
  listUnsentChatMessages,
  type UnsentChatMessage,
} from './listUnsentChatMessages'
import type { ChatCryptoKeys } from './loadChatCryptoKeys'
import { getRawDatabase } from '../../db'
import { createLogger } from '../../utils/logger'
import { findChatRoom } from '../chat'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { getUserUuid } from '../users/getUserUuid'

const logger = createLogger('chat-cloud')

/** The message's id in the log, given (and kept) before its first send, so a resend is one message. */
function cloudIdOf(message: UnsentChatMessage): string {
  if (message.cloudId) return message.cloudId
  const cloudId = crypto.randomUUID()
  getRawDatabase()
    .query('UPDATE chat_messages SET cloud_id = ? WHERE id = ?')
    .run(cloudId, message.id)
  return cloudId
}

function payloadOf(message: UnsentChatMessage): CloudChatPayload {
  return {
    v: 1,
    kind: 'message',
    room: message.roomId,
    roomName: findChatRoom(message.roomId)?.name ?? '',
    text: message.text,
    name: message.senderName,
    sentAt: message.createdAt,
    ...(message.guest && { guest: true }),
    sender: message.senderId === null ? null : getUserUuid(message.senderId),
    ...(message.senderDevice && { device: message.senderDevice }),
  }
}

/**
 * Sends the room clears made here, then every message not in the log yet,
 * oldest first. Stops at the first one that can't go now; a message the
 * log refuses for good (it can't take it) is logged and skipped.
 */
export async function pushChatMessages(
  identity: CloudIdentity,
  keys: ChatCryptoKeys,
  state: ChatCloudState,
): Promise<AppendOutcome | null> {
  for (const clear of readChatCloudState(state.churchId).pendingClears) {
    const outcome = await appendToChatLog(identity, keys, clear.messageId, {
      v: 1,
      kind: 'clear',
      room: clear.room,
      sentAt: clear.sentAt,
      before: clear.before,
    })
    if (!outcome.ok && outcome.reason !== 'refused') return outcome
    if (outcome.ok) {
      state.roomClears[clear.room] = Math.max(
        clear.before,
        state.roomClears[clear.room] ?? 0,
      )
    }
    upsertChatCloudState(state)
    upsertPendingChatClears((clears) =>
      clears.filter((pending) => pending.messageId !== clear.messageId),
    )
  }
  for (;;) {
    const batch = listUnsentChatMessages(CHAT_CLOUD_PUSH_BATCH)
    if (batch.length === 0) return null
    for (const message of batch) {
      const outcome = await appendToChatLog(
        identity,
        keys,
        cloudIdOf(message),
        payloadOf(message),
      )
      if (!outcome.ok && outcome.reason !== 'refused') return outcome
      // Refused for good: kept here only (seq 0 never matches a log's).
      if (!outcome.ok)
        logger.warning(
          `The chat log refused message ${message.id} (HTTP ${outcome.status})`,
        )
      getRawDatabase()
        .query('UPDATE chat_messages SET cloud_seq = ? WHERE id = ?')
        .run(outcome.ok ? outcome.seq : 0, message.id)
    }
  }
}
