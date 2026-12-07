import type { DeviceAccount } from '~/features/browser-server'
import { isChurchSlug } from './churchPage'
import { DeviceRefusedError } from './fetchReadUrl'

const TIMEOUT_MS = 15_000

/** This device on the sync service, the user its token is for, and its church's name and address. */
export interface CloudDevice {
  deviceId: string
  userId: string
  /** Absent: the church isn't named yet (no page, no address of its own). */
  churchName?: string
  slug: string | null
  /** The user and its role; null from an older backend. */
  account: DeviceAccount | null
}

/**
 * Asks the sync service whose device this token is
 * (`GET /sync/churches/:id/device`): the browser signs in as that user when
 * it runs the church's server itself. A 401 means it was revoked.
 */
export async function fetchDevice(input: {
  serviceUrl: string
  churchId: string
  token: string
}): Promise<CloudDevice> {
  const response = await fetch(
    `${input.serviceUrl}/sync/churches/${encodeURIComponent(input.churchId)}/device`,
    {
      headers: { Authorization: `Bearer ${input.token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  )
  if (response.status === 401) throw new DeviceRefusedError()
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const { deviceId, userId, church, account } = (await response.json()) as {
    deviceId: string
    userId: string | null
    church?: { name: string | null; slug: string | null }
    account?: DeviceAccount | null
  }
  if (!userId) throw new DeviceRefusedError()
  return {
    deviceId,
    userId,
    ...(church?.name && { churchName: church.name }),
    slug: isChurchSlug(church?.slug) ? church.slug : null,
    account: account ?? null,
  }
}
