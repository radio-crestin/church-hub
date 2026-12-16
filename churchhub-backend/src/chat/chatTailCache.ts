import type { SyncStore } from '../sync/state/ChurchState'
import { chatPrefix } from './chatPageKey'
import { readChatPage } from './readChatPage'
import type { ChatTail } from './types'

/** How long a read tail answers the list calls, unless a write here or a notice drops it sooner. */
export const CHAT_TAIL_TTL_MS = 15_000
/** Past this many churches, the expired ones are dropped, then the oldest. */
const MAX_CHURCHES = 1_000

const cached = new Map<string, { tail: Promise<ChatTail>; at: number }>()

/** The log's page keys and its newest page, read from the bucket. */
async function readChatTail(store: SyncStore, churchId: string): Promise<ChatTail> {
  const keys = (await store.states.list(chatPrefix(churchId))).sort()
  const last = keys.at(-1)
  const found = last ? await readChatPage(store, last) : null
  // Deleted between the listing and the read (a clear): read again.
  if (last && !found) return readChatTail(store, churchId)
  return { keys, page: found?.page ?? null, etag: found?.etag ?? null }
}

function makeRoom(now: number): void {
  for (const [churchId, entry] of cached) {
    if (now - entry.at >= CHAT_TAIL_TTL_MS) cached.delete(churchId)
  }
  for (const churchId of cached.keys()) {
    if (cached.size < MAX_CHURCHES) return
    cached.delete(churchId)
  }
}

/**
 * The church's chat tail, from this process's memory for up to 15 s, so
 * the long polls of a whole church cost the bucket one read; `fresh`
 * always reads. Each write here replaces it (rememberChatTail), and a
 * notice of another replica's write drops it, so only a write elsewhere
 * nobody here waits on shows late (15 s at most). Writes never trust it:
 * they are conditional, and read again when refused.
 */
export function loadChatTail(
  store: SyncStore,
  churchId: string,
  { fresh = false, now = Date.now() }: { fresh?: boolean; now?: number } = {}
): Promise<ChatTail> {
  const entry = cached.get(churchId)
  if (!fresh && entry && now - entry.at < CHAT_TAIL_TTL_MS) return entry.tail
  if (cached.size >= MAX_CHURCHES) makeRoom(now)
  const tail = readChatTail(store, churchId)
  cached.set(churchId, { tail, at: now })
  const forget = () => {
    if (cached.get(churchId)?.tail === tail) cached.delete(churchId)
  }
  tail.catch(forget)
  return tail
}

/** The tail this process just wrote. */
export function rememberChatTail(churchId: string, tail: ChatTail): void {
  cached.set(churchId, { tail: Promise.resolve(tail), at: Date.now() })
}

/** Drops the church's tail: it changed elsewhere. */
export function forgetChatTail(churchId: string): void {
  cached.delete(churchId)
}
