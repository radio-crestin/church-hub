import { relayFetch } from '~/features/remote-access/tunnel/relayFetch'
import { DeviceRefusedError } from './fetchReadUrl'
import type { ShortJoinLink } from './parseJoinLink'
import {
  type CloudDevice,
  type DeviceBody,
  toCloudDevice,
} from './toCloudDevice'

const TIMEOUT_MS = 15_000

/**
 * A short join link's church, found by its address and the device token
 * (`GET /sync/churches/by-slug/:slug/device`): its id, where it is read,
 * and the device. A 401 means the token (or the address) is no good.
 */
export async function fetchDeviceByAddress(
  link: ShortJoinLink,
): Promise<CloudDevice & { churchId: string; readUrl: string }> {
  const response = await relayFetch(
    `${link.serviceUrl}/sync/churches/by-slug/${encodeURIComponent(link.slug)}/device`,
    {
      headers: { Authorization: `Bearer ${link.token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  )
  if (response.status === 401) throw new DeviceRefusedError()
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body = (await response.json()) as DeviceBody & {
    churchId: string
    readUrl: string
  }
  return {
    ...toCloudDevice(body),
    churchId: body.churchId,
    readUrl: body.readUrl,
  }
}
