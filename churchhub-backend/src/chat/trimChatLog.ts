import type { SyncStore } from '../sync/state/ChurchState'
import { CHAT_RETENTION_MS } from './constants'
import { readChatPage } from './readChatPage'
import { writeChatPage } from './writeChatPage'

/**
 * Drops the messages of one church's log older than the 90 days: deletes
 * the pages they fill (and empty ones), oldest first, and rewrites the
 * page they end in.
 * The newest page always stays, so seqs go on. A page changed meanwhile
 * (an append) is left for the next run. How many messages it dropped.
 */
export async function trimChatLog(store: SyncStore, keys: string[], now = Date.now()): Promise<number> {
  const cutoff = now - CHAT_RETENTION_MS
  let dropped = 0
  for (const [index, key] of keys.entries()) {
    const found = await readChatPage(store, key)
    if (!found) continue
    const { page, etag } = found
    const kept = page.messages.filter((message) => message.at >= cutoff)
    // An empty page before the newest (left by a run that read an older
    // listing) goes too, or every run would stop at it.
    if (kept.length === 0 && index < keys.length - 1) {
      await store.states.delete(key)
      dropped += page.messages.length
      continue
    }
    if (kept.length === page.messages.length) break
    const carried = page.carried.filter((ref) => ref.at >= cutoff)
    if (await writeChatPage(store, key, { ...page, messages: kept, carried }, etag)) {
      dropped += page.messages.length - kept.length
    }
    break
  }
  return dropped
}
