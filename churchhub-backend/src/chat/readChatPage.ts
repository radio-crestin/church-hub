import type { SyncStore } from '../sync/state/ChurchState'
import { openJson } from '../sync/state/openJson'
import { CHAT_PAGE_INFO } from './chatPageKey'
import type { ChatPage } from './types'

/** The page at `key` and its ETag, or null when it is gone. */
export async function readChatPage(
  store: SyncStore,
  key: string
): Promise<{ page: ChatPage; etag: string } | null> {
  const object = await store.states.get(key)
  if (!object) return null
  return {
    page: await openJson<ChatPage>(object.bytes, key, store.secret, CHAT_PAGE_INFO),
    etag: object.etag,
  }
}
