import type { SyncStore } from '../sync/state/ChurchState'
import { sealJson } from '../sync/state/sealJson'
import { CHAT_PAGE_INFO } from './chatPageKey'
import type { ChatPage } from './types'

/**
 * Saves the page, sealed and bound to its key (so no page passes for
 * another), only if it still has `etag` (null: only if there is none yet).
 * The new ETag, or null when the condition failed.
 */
export async function writeChatPage(
  store: SyncStore,
  key: string,
  page: ChatPage,
  etag: string | null
): Promise<string | null> {
  return store.states.put(key, await sealJson(page, key, store.secret, CHAT_PAGE_INFO), {
    contentType: 'application/octet-stream',
    cacheControl: 'no-store',
    ...(etag === null ? { ifNoneMatch: '*' as const } : { ifMatch: etag }),
  })
}
