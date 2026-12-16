import { openCloudChatEntry } from '@church-hub/chat-crypto'

import { type ChatCloudState, upsertChatCloudState } from './chatCloudState'
import { cloudChatRequest } from './cloudChatRequest'
import type { ChatCryptoKeys } from './loadChatCryptoKeys'
import {
  type LoggedChatMessage,
  storePulledChatMessage,
} from './storePulledChatMessage'
import { getRawDatabase } from '../../db'
import { createLogger } from '../../utils/logger'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'

const logger = createLogger('chat-cloud')

interface ChatMessageList {
  messages: LoggedChatMessage[]
  cursor: number
  more: boolean
}

export type PullOutcome = 'changed' | 'unchanged' | 'off' | 'retry'

/** Marks a message sent from here as stored at its seq; whether it was one of ours. */
function isOwn(logged: LoggedChatMessage): boolean {
  return (
    getRawDatabase()
      .query('UPDATE chat_messages SET cloud_seq = ? WHERE cloud_id = ?')
      .run(logged.seq, logged.messageId).changes > 0
  )
}

/** Keeps one logged message, or its clear; whether anything changed here. */
async function keep(
  identity: CloudIdentity,
  keys: ChatCryptoKeys,
  state: ChatCloudState,
  logged: LoggedChatMessage,
): Promise<boolean> {
  if (isOwn(logged)) return false
  const cryptoKey = keys.byId.get(logged.keyId)
  if (!cryptoKey) {
    logger.warning(`No chat key ${logged.keyId} for message seq ${logged.seq}`)
    return false
  }
  const address = { churchId: identity.churchId, messageId: logged.messageId }
  const payload = await openCloudChatEntry(logged, cryptoKey, address).catch(
    (error: Error) => {
      logger.warning(
        `Chat message seq ${logged.seq} can't be read: ${error.message}`,
      )
      return null
    },
  )
  if (!payload) return false
  if (payload.kind === 'clear') {
    state.roomClears[payload.room] = logged.seq
    return (
      getRawDatabase()
        .query('DELETE FROM chat_messages WHERE room_id = ? AND cloud_seq < ?')
        .run(payload.room, logged.seq).changes > 0
    )
  }
  return storePulledChatMessage(logged, payload, state.roomClears[payload.room])
}

/**
 * Reads the log after the bridge's cursor (waiting up to `waitSeconds`
 * for something new) and keeps what phones sent: new messages, and clears.
 */
export async function pullChatMessages(
  identity: CloudIdentity,
  keys: ChatCryptoKeys,
  state: ChatCloudState,
  waitSeconds: number,
  signal?: AbortSignal,
): Promise<PullOutcome> {
  let changed = false
  for (let wait = waitSeconds; ; wait = 0) {
    const { status, body } = await cloudChatRequest<ChatMessageList>(
      identity,
      'GET',
      `?after=${state.cursor}&wait=${wait}`,
      { signal },
    )
    if (status === 403 && body.code === 'chat_not_enabled') return 'off'
    if (status !== 200) return 'retry'
    for (const logged of body.messages) {
      if (await keep(identity, keys, state, logged)) changed = true
    }
    state.cursor = body.cursor
    upsertChatCloudState(state)
    if (!body.more) return changed ? 'changed' : 'unchanged'
  }
}
