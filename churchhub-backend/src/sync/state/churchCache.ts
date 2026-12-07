import type { SyncStore } from './ChurchState'
import { type ChurchVersion, readChurch } from './readChurch'

/** How long a read church state answers for the routes that use the cache. */
export const CHURCH_CACHE_TTL_MS = 15_000
/** Past this many churches, the expired ones are dropped. */
const PRUNE_ABOVE = 1_000

const cached = new Map<string, { version: Promise<ChurchVersion | null>; at: number }>()

function pruneExpired(now: number): void {
  for (const [churchId, entry] of cached) {
    if (now - entry.at >= CHURCH_CACHE_TTL_MS) cached.delete(churchId)
  }
}

/**
 * readChurch, answered from this process's memory for up to 15 s: for the
 * routes called many times a minute (/live), which can't wait on the
 * bucket for each call. Every write through writeChurch drops the church
 * at once (forgetCachedChurch); another replica's write, or a revoked
 * device, shows here after the TTL at most. Never write the version it
 * answers without updateChurch's compare-and-swap.
 */
export function readCachedChurch(
  store: SyncStore,
  churchId: string,
  now = Date.now()
): Promise<ChurchVersion | null> {
  const entry = cached.get(churchId)
  if (entry && now - entry.at < CHURCH_CACHE_TTL_MS) return entry.version
  if (cached.size > PRUNE_ABOVE) pruneExpired(now)
  const version = readChurch(store, churchId)
  cached.set(churchId, { version, at: now })
  version.catch(() => {
    if (cached.get(churchId)?.version === version) cached.delete(churchId)
  })
  return version
}

/** Drops the church from the cache: its state was just written. */
export function forgetCachedChurch(churchId: string): void {
  cached.delete(churchId)
}
