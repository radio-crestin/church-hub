import type { LiveSnapshot } from './types'

/** A live state older than a service is yesterday's: never shown again. */
export const LIVE_STATE_MAX_AGE_MS = 3 * 60 * 60 * 1000
/** The PC's own state counts as current only right after a restart. */
const OWN_RESTART_MS = 2 * 60 * 1000

/**
 * Whether the church PC, taking the live state back, shows what the
 * backend holds instead of its own: what a phone or browser presented while
 * the PC was off, within a service's time, or, right after it restarted,
 * what it showed itself. Otherwise the PC's own state (nothing, at start)
 * replaces it.
 */
export function shouldAdoptLive(
  snapshot: LiveSnapshot,
  now = Date.now(),
): boolean {
  if (!snapshot.state || snapshot.updatedAt === null) return false
  const age = now - snapshot.updatedAt
  if (snapshot.writer?.isServer) return age < OWN_RESTART_MS
  return age < LIVE_STATE_MAX_AGE_MS
}
