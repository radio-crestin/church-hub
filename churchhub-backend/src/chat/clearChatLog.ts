import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { publishChatNotice } from './chatNotices'
import { chatPageKey } from './chatPageKey'
import { forgetChatTail, loadChatTail } from './chatTailCache'
import { writeChatPage } from './writeChatPage'

const MAX_ATTEMPTS = 8

/**
 * Clears the church's chat: closes its newest page, starts an empty one
 * after it (so seqs go on, and `oldestSeq` tells every device to drop
 * what it shows), then deletes every page before. A message appended
 * while it runs lands after the clear and stays.
 */
export async function clearChatLog(
  store: SyncStore,
  hub: SharedScreenHub,
  churchId: string
): Promise<void> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { keys, page, etag } = await loadChatTail(store, churchId, { fresh: true })
    if (!page || (keys.length === 1 && page.messages.length === 0)) return
    const closed = { ...page, closed: true }
    if (!page.closed && !(await writeChatPage(store, keys.at(-1) as string, closed, etag))) {
      continue
    }
    const emptyKey = chatPageKey(churchId, page.lastSeq + 1)
    const empty = { messages: [], lastSeq: page.lastSeq, carried: [], closed: false }
    // Refused when it is there already: a message appended since the close started it.
    await writeChatPage(store, emptyKey, empty, null)
    for (const key of keys) {
      if (key < emptyKey) await store.states.delete(key)
    }
    forgetChatTail(churchId)
    await publishChatNotice(hub, churchId)
    return
  }
  throw new SyncError(503, 'busy', 'Too many concurrent writes, try again')
}
