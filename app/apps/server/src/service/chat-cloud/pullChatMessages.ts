import {
  cloudChatEntryRefusal,
  openCloudChatEntry,
} from '@church-hub/chat-crypto'

import { type ChatCloudState, upsertChatCloudState } from './chatCloudState'
import { upsertChatKeyProof } from './chatKeyProofs'
import { cloudChatRequest } from './cloudChatRequest'
import type { ChatCryptoKeys } from './loadChatCryptoKeys'
import {
  type LoggedChatMessage,
  storePulledChatMessage,
} from './storePulledChatMessage'
import { getRawDatabase } from '../../db'
import { saveInBackground } from '../../db/writeTurns'
import { createLogger } from '../../utils/logger'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'

const logger = createLogger('chat-cloud')

interface ChatMessageList {
  messages: LoggedChatMessage[]
  cursor: number
  more: boolean
}

export type PullOutcome = 'changed' | 'unchanged' | 'off' | 'retry'

/**
 * Whether the message is here already: sent from here (marked as stored at
 * its seq, unless it was before), or read before and listed again.
 */
function isKept(logged: LoggedChatMessage): boolean {
  const db = getRawDatabase()
  const row = db
    .query<{ cloud_seq: number | null }, [string]>(
      'SELECT cloud_seq FROM chat_messages WHERE cloud_id = ?',
    )
    .get(logged.messageId)
  if (!row) return false
  if (row.cloud_seq === null) {
    db.query('UPDATE chat_messages SET cloud_seq = ? WHERE cloud_id = ?').run(
      logged.seq,
      logged.messageId,
    )
  }
  return true
}

/**
 * Keeps one logged message, or its clear; whether anything changed here.
 * One that can't be read, or isn't from who the log says wrote it, is
 * logged and dropped.
 */
async function keep(
  identity: CloudIdentity,
  keys: ChatCryptoKeys,
  state: ChatCloudState,
  logged: LoggedChatMessage,
): Promise<boolean> {
  const cryptoKey = keys.byId.get(logged.keyId)
  if (!cryptoKey) {
    logger.warning(`No chat key ${logged.keyId} for message seq ${logged.seq}`)
    upsertChatKeyProof(logged)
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
  const refusal = cloudChatEntryRefusal(payload, logged.userId)
  if (refusal) {
    logger.warning(`Chat message seq ${logged.seq} refused: ${refusal}`)
    return false
  }
  if (payload.kind === 'clear') {
    const reach = Math.max(payload.before, state.roomClears[payload.room] ?? 0)
    state.roomClears[payload.room] = reach
    return saveInBackground(
      () =>
        getRawDatabase()
          .query(
            'DELETE FROM chat_messages WHERE room_id = ? AND cloud_seq <= ?',
          )
          .run(payload.room, reach).changes > 0,
    )
  }
  return saveInBackground(
    () =>
      !isKept(logged) &&
      storePulledChatMessage(logged, payload, state.roomClears[payload.room]),
  )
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
    if (body.cursor !== state.cursor || body.messages.length > 0) {
      state.cursor = body.cursor
      await saveInBackground(() => upsertChatCloudState(state))
    }
    if (!body.more) return changed ? 'changed' : 'unchanged'
  }
}
