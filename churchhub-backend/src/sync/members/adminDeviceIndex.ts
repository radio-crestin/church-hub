import type { SyncStore } from '../state/ChurchState'

const PREFIX = 'sync-admin-devices/'

/** A device a Church Hub super admin opened: whose, and until when. */
export interface AdminDeviceMarker {
  churchId: string
  deviceId: string
  googleSub: string
  email: string
  /** Unix seconds. */
  expiresAt: number
}

const keyOf = (churchId: string, deviceId: string) => `${PREFIX}${churchId}/${deviceId}`

/**
 * Every device a super admin opened is marked in the private store
 * (`sync-admin-devices/<churchId>/<deviceId>`), so the sweep
 * (sweepAdminDevices) finds them without reading every church.
 */
export async function markAdminDevice(store: SyncStore, marker: AdminDeviceMarker): Promise<void> {
  await store.states.put(
    keyOf(marker.churchId, marker.deviceId),
    new TextEncoder().encode(JSON.stringify(marker)),
    { contentType: 'application/json', cacheControl: 'no-store' }
  )
}

export async function unmarkAdminDevice(store: SyncStore, churchId: string, deviceId: string) {
  await store.states.delete(keyOf(churchId, deviceId))
}

export async function listAdminDeviceMarkers(store: SyncStore): Promise<AdminDeviceMarker[]> {
  const markers = await Promise.all(
    (await store.states.list(PREFIX)).map(async (key) => {
      const found = await store.states.get(key)
      return found
        ? (JSON.parse(new TextDecoder().decode(found.bytes)) as AdminDeviceMarker)
        : null
    })
  )
  return markers.filter((marker): marker is AdminDeviceMarker => marker !== null)
}
