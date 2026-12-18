import type { SyncStore } from '../sync/state/ChurchState'
import { chatPrefix } from './chatPageKey'
import { CHAT_CHURCH_MAX_BYTES } from './constants'

/**
 * Keeps the church's log within `maxBytes`: deletes its oldest pages,
 * never the newest, while together they hold more. The keys it deleted.
 */
export async function capChatLog(
  store: SyncStore,
  churchId: string,
  maxBytes = CHAT_CHURCH_MAX_BYTES
): Promise<Set<string>> {
  const pages = (await store.states.listWithEtags(chatPrefix(churchId))).sort((a, b) =>
    a.key < b.key ? -1 : 1
  )
  let total = pages.reduce((sum, page) => sum + page.size, 0)
  const deleted = new Set<string>()
  for (const page of pages.slice(0, -1)) {
    if (total <= maxBytes) break
    await store.states.delete(page.key)
    deleted.add(page.key)
    total -= page.size
  }
  return deleted
}
