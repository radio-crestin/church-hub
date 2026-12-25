import { relayFetch } from '~/features/remote-access/tunnel/relayFetch'
import { DeviceRefusedError } from './fetchReadUrl'
import type { ShortJoinLink } from './parseJoinLink'
import {
  type CloudDevice,
  type DeviceBody,
  toCloudDevice,
} from './toCloudDevice'

const TIMEOUT_MS = 15_000

/** A device whose church the service found: its id, and where it is read. */
export type FoundDevice = CloudDevice & { churchId: string; readUrl: string }

/** What the service says at `url` of the device behind `token`; a 401 means the token, or what names its church, is no good. */
async function fetchFoundDevice(
  url: string,
  token: string,
  init: RequestInit = {},
): Promise<FoundDevice> {
  const response = await relayFetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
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

/**
 * A short join link's church, found by its address and the device token
 * (`GET /sync/churches/by-slug/:slug/device`).
 */
export const fetchDeviceByAddress = ({
  serviceUrl,
  slug,
  token,
}: ShortJoinLink): Promise<FoundDevice> =>
  fetchFoundDevice(
    `${serviceUrl}/sync/churches/by-slug/${encodeURIComponent(slug)}/device`,
    token,
  )

/**
 * The church whose computer answers in `room`, for a device that knows only
 * that and its token (`POST /sync/churches/by-room/device`).
 */
export const fetchDeviceByRoom = (input: {
  serviceUrl: string
  room: string
  token: string
}): Promise<FoundDevice> =>
  fetchFoundDevice(
    `${input.serviceUrl}/sync/churches/by-room/device`,
    input.token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: input.room }),
    },
  )
