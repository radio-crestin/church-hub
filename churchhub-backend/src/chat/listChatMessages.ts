import type { SyncStore } from '../sync/state/ChurchState'
import { firstSeqOf } from './chatPageKey'
import { loadChatTail } from './chatTailCache'
import { CHAT_LIST_MAX_MESSAGES, CHAT_RETENTION_MS } from './constants'
import { readChatPage } from './readChatPage'
import type { ChatMessageList, StoredChatMessage } from './types'

/** The index of the page holding `seq` (the first page when none starts before it). */
function pageHolding(keys: string[], seq: number): number {
  for (let index = keys.length - 1; index > 0; index--) {
    if (firstSeqOf(keys[index]) <= seq) return index
  }
  return 0
}

const answered = ({ deviceId: _, ...message }: StoredChatMessage) => message

/**
 * The church's messages after seq `after`, oldest first, at most 200
 * (`more`: others follow), none older than the 90 days even before the
 * retention job deletes them. `oldestSeq`: every message before it is
 * gone (a clear, or the retention), so a device drops what it keeps of them.
 */
export async function listChatMessages(
  store: SyncStore,
  churchId: string,
  after: number,
  now = Date.now()
): Promise<ChatMessageList> {
  const { keys, page: tailPage } = await loadChatTail(store, churchId)
  const lastSeq = tailPage?.lastSeq ?? 0
  const oldestSeq = keys.length > 0 ? firstSeqOf(keys[0]) : 1
  const found: StoredChatMessage[] = []
  const cutoff = now - CHAT_RETENTION_MS
  for (let index = pageHolding(keys, after + 1); index < keys.length; index++) {
    const isTail = index === keys.length - 1
    // A page gone since the listing was cleared or expired: its messages are too.
    const page = isTail ? tailPage : (await readChatPage(store, keys[index]))?.page
    for (const message of page?.messages ?? []) {
      if (message.seq > after && message.at >= cutoff) found.push(message)
    }
    if (found.length > CHAT_LIST_MAX_MESSAGES) break
  }
  const more = found.length > CHAT_LIST_MAX_MESSAGES
  const messages = found.slice(0, CHAT_LIST_MAX_MESSAGES).map(answered)
  return {
    messages,
    cursor: more ? (messages.at(-1)?.seq as number) : lastSeq,
    oldestSeq,
    more,
  }
}
