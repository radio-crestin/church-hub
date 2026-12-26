import { fetchJsonWithStatus } from '~/utils/fetcher'

/** A device of this church on the cloud sync service (server /api/sync/cloud). */
export interface CloudDevice {
  id: string
  name: string
  /** The account it writes as (null: this computer itself). */
  userId: number | null
  isServer: boolean
  /** Unix seconds. */
  createdAt: number
  revokedAt: number | null
  /** Unix seconds it last reached Church Hub Cloud; null: not yet. */
  lastSeenAt: number | null
  /** Unix seconds a Church Hub admin's device stops working; null: never. */
  expiresAt: number | null
}

export interface AddedCloudDevice {
  deviceId: string
  /** The link (and QR code) the device opens to join the church. */
  joinUrl: string
}

async function cloudRequest<T>(
  url: string,
  method: 'GET' | 'POST' | 'DELETE',
  body?: unknown,
): Promise<T> {
  const { status, body: json } = await fetchJsonWithStatus<{
    data?: T
    error?: string
  }>(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    // Answered once the sync service has (a first connect registers too).
    timeout: 60_000,
  })
  if (status >= 400 || json.data === undefined) {
    throw new Error(json.error ?? `HTTP ${status}`)
  }
  return json.data
}

/** What making a link needs to know of Church Hub Cloud. */
export interface CloudConnection {
  connected: boolean
  /** Someone signed in to Church Hub Cloud on the church computer. */
  signedIn: boolean
  /** This user may connect the church: here, or anywhere once signed in. */
  canConnect: boolean
}

export function getCloudConnection(): Promise<CloudConnection> {
  return cloudRequest('/api/sync/cloud/connection', 'GET')
}

/**
 * Registers this computer's church on the cloud sync service: owned by whoever
 * is signed in here with Google, else as a guest.
 */
export function connectCloud(): Promise<{ churchId: string }> {
  return cloudRequest('/api/sync/cloud', 'POST', {})
}

export function listCloudDevices(): Promise<CloudDevice[]> {
  return cloudRequest('/api/sync/cloud/devices', 'GET')
}

/** Mints a device token for `userId`: the device joins with the link. */
export function addCloudDevice(input: {
  userId: number
  name: string
}): Promise<AddedCloudDevice> {
  return cloudRequest('/api/sync/cloud/devices', 'POST', input)
}

export function revokeCloudDevice(deviceId: string): Promise<unknown> {
  return cloudRequest(
    `/api/sync/cloud/devices/${encodeURIComponent(deviceId)}`,
    'DELETE',
  )
}
