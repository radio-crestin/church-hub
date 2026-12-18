import type { DeviceRecord, SyncStore } from '../state/ChurchState'
import { seenKey } from './seenKey'

/**
 * When the device last called (unix seconds; null: not since it was made):
 * what noteSeen kept, else what the church's state held before it did.
 */
export async function readSeen(
  store: SyncStore,
  churchId: string,
  device: DeviceRecord
): Promise<number | null> {
  const seen = await store.seen.get(seenKey(churchId, device.id))
  return seen ? Number(seen) : (device.lastSeenAt ?? null)
}
