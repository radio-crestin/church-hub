import { createSyncStore } from '../sync/state/createSyncStore'
import type { Bindings } from '../types'
import { mapWithLimit } from '../utils/mapWithLimit'
import { forgetChatTail } from './chatTailCache'
import { trimChatLog } from './trimChatLog'

/** Churches trimmed at once. */
const CONCURRENCY = 4

/** Each church's page keys, oldest first. */
function groupByChurch(keys: string[]): Map<string, string[]> {
  const churches = new Map<string, string[]>()
  for (const key of keys.sort()) {
    const churchId = key.split('/')[1]
    churches.set(churchId, [...(churches.get(churchId) ?? []), key])
  }
  return churches
}

/** The hourly job (Node): every church's chat loses its messages older than the 90 days. */
export async function runChatRetention(env: Bindings, now = Date.now()): Promise<void> {
  if (!env.SYNC_SECRET) return
  try {
    const store = createSyncStore(env)
    const churches = groupByChurch(await store.states.list('chat/'))
    const dropped = await mapWithLimit([...churches], CONCURRENCY, async ([churchId, keys]) => {
      const count = await trimChatLog(store, keys, now)
      if (count > 0) forgetChatTail(churchId)
      return count
    })
    const total = dropped.reduce((sum, count) => sum + count, 0)
    if (total > 0) console.log(`[chat] retention dropped ${total} message(s)`)
  } catch (error) {
    console.error('[chat] chat retention failed:', error)
  }
}
