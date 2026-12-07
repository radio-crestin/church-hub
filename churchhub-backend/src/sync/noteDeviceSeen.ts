import type { SyncStore } from './state/ChurchState'
import type { ChurchVersion } from './state/readChurch'
import { updateChurch } from './state/updateChurch'
import type { SyncCaller } from './types'

/** A device's last-seen time is rewritten at most this often. */
export const SEEN_EVERY_SECONDS = 10 * 60

/**
 * Notes when a phone or browser last called (to ten minutes), for the
 * church's device list. The church server's is kept with its installation
 * (checkInstallation). Returns the church as it is after any write.
 */
export async function noteDeviceSeen(
  store: SyncStore,
  church: ChurchVersion,
  who: SyncCaller
): Promise<ChurchVersion> {
  if (who.isServer) return church
  const now = Math.floor(Date.now() / 1000)
  const seen = (lastSeenAt: number | null | undefined) =>
    now - (lastSeenAt ?? 0) < SEEN_EVERY_SECONDS
  const device = church.state.devices.find((d) => d.id === who.deviceId)
  if (!device || seen(device.lastSeenAt)) return church

  const { state, etag } = await updateChurch(
    store,
    church.state.id,
    async (next) => {
      const current = next.devices.find((d) => d.id === who.deviceId)
      if (!current || seen(current.lastSeenAt)) return null
      current.lastSeenAt = now
      return { next, result: current.id }
    },
    church
  )
  return { state, etag }
}
