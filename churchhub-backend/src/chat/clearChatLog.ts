import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { publishChatNotice } from './chatNotices'
import { chatPageKey } from './chatPageKey'
import { forgetChatTail, loadChatTail } from './chatTailCache'
import type { ChatPage } from './types'
import { writeChatPage } from './writeChatPage'

const MAX_ATTEMPTS = 8

/**
 * Clears the church's chat: closes its newest page, starts an empty one
 * after it (so seqs go on, and `oldestSeq` tells every device to drop
 * what it shows), then deletes every page before. An empty newest page
 * (a clear before, the retention) stays the open one, with no references
 * to older messages either, so their resends are new messages. A message
 * appended while it runs lands after the clear and stays.
 */
export async function clearChatLog(
  store: SyncStore,
  hub: SharedScreenHub,
  churchId: string
): Promise<void> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { keys, page, etag } = await loadChatTail(store, churchId, { fresh: true })
    if (!page) return
    const tailKey = keys.at(-1) as string
    let firstKept: string
    if (page.messages.length === 0) {
      const clean = !page.closed && page.carried.length === 0
      if (clean && keys.length === 1) return
      const reopened: ChatPage = { ...page, carried: [], closed: false }
      if (!clean && !(await writeChatPage(store, tailKey, reopened, etag))) continue
      firstKept = tailKey
    } else {
      const closed = { ...page, closed: true }
      if (!page.closed && !(await writeChatPage(store, tailKey, closed, etag))) continue
      firstKept = chatPageKey(churchId, page.lastSeq + 1)
      const empty: ChatPage = { messages: [], lastSeq: page.lastSeq, carried: [], closed: false }
      // Refused when it is there already: a message appended since the close started it.
      await writeChatPage(store, firstKept, empty, null)
    }
    for (const key of keys) {
      if (key < firstKept) await store.states.delete(key)
    }
    forgetChatTail(churchId)
    await publishChatNotice(hub, churchId)
    return
  }
  throw new SyncError(503, 'busy', 'Too many concurrent writes, try again')
}
