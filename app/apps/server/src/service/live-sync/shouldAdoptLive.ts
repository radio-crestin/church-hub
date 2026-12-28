import type { LiveSnapshot } from './types'

/** A live state older than a service is yesterday's: never shown again. */
export const LIVE_STATE_MAX_AGE_MS = 3 * 60 * 60 * 1000

/**
 * Whether the church PC, taking the live state back, shows what the
 * backend holds instead of its own (nothing, at start): what a phone or
 * browser presented while the PC was off, within a service's time. What the
 * PC itself was showing when it stopped (`interruptedAt`: since when) never
 * goes back on the projector by itself: the operator goes on from where they
 * choose (service/interrupted-slide).
 */
export function shouldAdoptLive(
  snapshot: LiveSnapshot,
  interruptedAt = 0,
): boolean {
  if (!snapshot.state || snapshot.updatedAt === null) return false
  if (snapshot.writer?.isServer || snapshot.updatedAt <= interruptedAt)
    return false
  return Date.now() - snapshot.updatedAt < LIVE_STATE_MAX_AGE_MS
}
