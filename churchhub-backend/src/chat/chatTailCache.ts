import type { SyncStore } from '../sync/state/ChurchState'
import { chatPrefix } from './chatPageKey'
import { readChatPage } from './readChatPage'
import type { ChatTail } from './types'

/** How long a read tail answers the list calls, unless a write here or a notice drops it sooner. */
export const CHAT_TAIL_TTL_MS = 15_000
/** Past this many churches, the expired ones are dropped, then the oldest. */
const MAX_CHURCHES = 1_000

const cached = new Map<string, { tail: ChatTail; at: number }>()
/** Reads under way, shared by the calls that find no tail cached. */
const reading = new Map<string, Promise<ChatTail>>()
/** +1 at each forget: a read started before one may be stale, so it isn't kept. */
let generation = 0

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

const lastSeqOf = (tail: ChatTail) => tail.page?.lastSeq ?? 0

/**
 * Keeps `tail` unless the one kept is newer: a log's lastSeq only grows,
 * so a lower one is a read or a write that answered late.
 */
function keep(churchId: string, tail: ChatTail, at: number): void {
  const known = cached.get(churchId)
  if (known && lastSeqOf(known.tail) > lastSeqOf(tail)) return
  if (!known && cached.size >= MAX_CHURCHES) makeRoom(at)
  cached.set(churchId, { tail, at })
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
  if (!fresh && entry && now - entry.at < CHAT_TAIL_TTL_MS) return Promise.resolve(entry.tail)
  const pending = reading.get(churchId)
  if (!fresh && pending) return pending
  const started = generation
  const read = readChatTail(store, churchId).then((tail) => {
    if (generation === started) keep(churchId, tail, now)
    return tail
  })
  if (!fresh) {
    reading.set(churchId, read)
    const done = () => {
      if (reading.get(churchId) === read) reading.delete(churchId)
    }
    read.then(done, done)
  }
  return read
}

/** Taken before a write: rememberChatTail drops its tail if the cache was forgotten since. */
export const chatTailGeneration = (): number => generation

/**
 * The tail this process just wrote, kept only when it is the newest seen
 * and nothing (a clear, a notice) dropped the cache since `since`.
 */
export function rememberChatTail(churchId: string, tail: ChatTail, since: number): void {
  if (generation === since) keep(churchId, tail, Date.now())
}

/** Drops the church's tail, and the reads under way: it changed elsewhere. */
export function forgetChatTail(churchId: string): void {
  generation++
  cached.delete(churchId)
  reading.delete(churchId)
}
