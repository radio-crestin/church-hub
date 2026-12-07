import type { ChurchState } from './state/ChurchState'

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
export function listDevices(state: ChurchState): DeviceSummary[] {
  return state.devices
    .map(({ id, name, userId, isServer, createdAt, revokedAt, lastSeenAt, expiresAt }) => ({
      id,
      name,
      userId,
      isServer,
      createdAt,
      revokedAt,
      lastSeenAt: lastSeenAt ?? null,
      expiresAt: expiresAt ?? null,
    }))
    .sort((a, b) => b.createdAt - a.createdAt)
}
