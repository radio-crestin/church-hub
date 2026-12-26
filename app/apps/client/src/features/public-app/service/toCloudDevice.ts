import { isMobile } from '~/config'
import { churchHubBackendUrl } from '~/features/app-links/service/churchHubBackendUrl'
import type { DeviceAccount } from '~/features/browser-server'
import { isChurchSlug } from './churchPage'
import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { DeviceRefusedError } from './fetchReadUrl'
import { isServiceUrl } from '../utils/isServiceUrl'

/** The sync service's answer about a device (GET …/device). */
export interface DeviceBody {
  deviceId: string
  userId: string | null
  church?: { name: string | null; slug: string | null }
  /** Where the PC answers; null: remote access off; absent: the PC never said. */
  pc?: { room: string; relayUrl: string } | null
  account?: DeviceAccount | null
}

/** This device on the sync service, the user its token is for, and its church's name and address. */
export interface CloudDevice {
  deviceId: string
  userId: string
  /** Absent: the church isn't named yet. */
  churchName?: string
  /** Its address (`/<slug>/…`); null from a service older than every church having one. */
  slug: string | null
  /** The user and its role; null from an older backend. */
  account: DeviceAccount | null
  /** The PC's room, as the PC last told the service (absent: none named). */
  pcSignalId?: string
  /** That room's signaling relay. */
  relayUrl?: string
}

/**
 * The relay the PC named. The phone app, whose HTTP client may reach any
 * host, asks Church Hub's own only (churchHubBackendUrl): one elsewhere
 * gives way to this build's.
 */
const relayOf = (relayUrl: string) =>
  isMobile() ? (churchHubBackendUrl(relayUrl) ?? CURRENT_BACKEND_URL) : relayUrl

/**
 * Where the PC answers, when the service names a room: a new one (its
 * remote access reset) reaches the device here. Off (null), or never said,
 * the room kept stands: the PC opens the same one when it turns back on.
 */
function pcOf(pc: DeviceBody['pc']) {
  if (!pc || !isServiceUrl(pc.relayUrl)) return {}
  return { pcSignalId: pc.room, relayUrl: relayOf(pc.relayUrl) }
}

/** The device as the web app keeps it; a device without a user is refused. */
export function toCloudDevice(body: DeviceBody): CloudDevice {
  const { deviceId, userId, church, pc, account } = body
  if (!userId) throw new DeviceRefusedError()
  return {
    deviceId,
    userId,
    ...(church?.name && { churchName: church.name }),
    slug: isChurchSlug(church?.slug) ? church.slug : null,
    account: account ?? null,
    ...pcOf(pc),
  }
}
