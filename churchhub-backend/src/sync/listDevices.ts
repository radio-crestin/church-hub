import { readSeen } from './seen/readSeen'
import type { ChurchState, SyncStore } from './state/ChurchState'

export interface DeviceSummary {
  id: string
  name: string
  userId: string | null
  isServer: boolean
  createdAt: number
  revokedAt: number | null
  /** Unix seconds it last called the service (to ten minutes); null: not since it was made. */
  lastSeenAt: number | null
  /** Unix seconds its token stops working (a Church Hub admin's); null: never. */
  expiresAt: number | null
}

/** The church's devices, newest first, without their token hashes. */
export async function listDevices(
  store: SyncStore,
  state: ChurchState
): Promise<DeviceSummary[]> {
  const devices = await Promise.all(
    state.devices.map(async (device) => ({
      id: device.id,
      name: device.name,
      userId: device.userId,
      isServer: device.isServer,
      createdAt: device.createdAt,
      revokedAt: device.revokedAt,
      lastSeenAt: await readSeen(store, state.id, device),
      expiresAt: device.expiresAt ?? null,
    }))
  )
  return devices.sort((a, b) => b.createdAt - a.createdAt)
}
