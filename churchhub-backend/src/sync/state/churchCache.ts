import type { SyncStore } from './ChurchState'
import { type ChurchVersion, readChurch } from './readChurch'

/**
 * How long a read church state answers for the routes that use the cache:
 * every write here replaces it at once, so this bounds only what reaches
 * the bucket otherwise (another replica, setChatLog.ts, a device revoked
 * there), which the chat's routes promise within 15 s.
 */
export const CHURCH_CACHE_TTL_MS = 15_000
/** Past this many churches, the expired ones are dropped, then the oldest. */
const MAX_CHURCHES = 1_000

const cached = new Map<string, { version: Promise<ChurchVersion | null>; at: number }>()

/** Keeps the cache under MAX_CHURCHES: the expired go first, then the oldest. */
function makeRoom(now: number): void {
  for (const [churchId, entry] of cached) {
    if (now - entry.at >= CHURCH_CACHE_TTL_MS) cached.delete(churchId)
  }
  for (const churchId of cached.keys()) {
    if (cached.size < MAX_CHURCHES) return
    cached.delete(churchId)
  }
}

/**
 * readChurch, answered from this process's memory for up to 15 s: for the
 * routes called many times a minute (/live), which can't wait on the
 * bucket for each call. Every write through writeChurch replaces the
 * church at once (rememberCachedChurch), or drops it when it failed
 * (forgetCachedChurch); another replica's write, or a revoked device,
 * shows here after the TTL at most. Never write the version it
 * answers without updateChurch's compare-and-swap.
 */
export function readCachedChurch(
  store: SyncStore,
  churchId: string,
  now = Date.now()
): Promise<ChurchVersion | null> {
  const entry = cached.get(churchId)
  if (entry && now - entry.at < CHURCH_CACHE_TTL_MS) return entry.version
  if (cached.size >= MAX_CHURCHES) makeRoom(now)
  const version = readChurch(store, churchId)
  cached.set(churchId, { version, at: now })
  // Only a church that exists is kept: unknown ids would fill the cache.
  const forget = () => {
    if (cached.get(churchId)?.version === version) cached.delete(churchId)
  }
  version.then((found) => {
    if (!found) forget()
  }, forget)
  return version
}

/** Drops the church from the cache: a write of its state failed. */
export function forgetCachedChurch(churchId: string): void {
  cached.delete(churchId)
}

/**
 * Keeps the state just written as the cached one (a copy: the writer's
 * own may change), so the routes that use the cache needn't read it back.
 */
export function rememberCachedChurch(version: ChurchVersion, now = Date.now()): void {
  if (!cached.has(version.state.id) && cached.size >= MAX_CHURCHES) makeRoom(now)
  const copy = { state: structuredClone(version.state), etag: version.etag }
  cached.set(version.state.id, { version: Promise.resolve(copy), at: now })
}
