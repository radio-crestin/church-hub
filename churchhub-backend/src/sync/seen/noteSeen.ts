import type { SyncStore } from '../state/ChurchState'
import { seenKey } from './seenKey'

/** A device's last-seen time is written at most this often. */
export const SEEN_EVERY_SECONDS = 10 * 60
/** How long a last-seen time is kept after the device's last call. */
const SEEN_KEPT_SECONDS = 400 * 24 * 60 * 60
/** Past this many devices noted, the memory of the latest writes starts over. */
const MAX_REMEMBERED = 10_000

/** When this process last wrote each device's time (unix seconds). */
const written = new Map<string, number>()

/**
 * Notes that the device called now (to ten minutes), for the church's
 * device list: in the store's key-value store, never the church's state,
 * so a call writes nothing to the bucket. Written at most every ten
 * minutes a device.
 */
export async function noteSeen(
  store: SyncStore,
  churchId: string,
  deviceId: string
): Promise<void> {
  const key = seenKey(churchId, deviceId)
  const now = Math.floor(Date.now() / 1000)
  if (now - (written.get(key) ?? 0) < SEEN_EVERY_SECONDS) return
  if (written.size >= MAX_REMEMBERED) written.clear()
  written.set(key, now)
  await store.seen.put(key, String(now), { expirationTtl: SEEN_KEPT_SECONDS })
}
