import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { DEFAULT_SYNC_SERVICE_URL } from './defaultSyncServiceUrl'
import { isServiceUrl } from '../utils/isServiceUrl'

/** A long join link: the church and the PC's room in the link itself. */
export interface JoinLink {
  serviceUrl: string
  churchId: string
  token: string
  pcSignalId: string | null
  /** The signaling relay the PC's room is on (`/signal`, T-174). */
  relayUrl: string
}

/**
 * A short join link: the church's address and the device token alone; the
 * service names the church, its read path and the PC's room by them.
 */
export interface ShortJoinLink {
  serviceUrl: string
  slug: string
  token: string
}

/**
 * A church id is 12 random bytes in base64url. The read path's secret
 * follows it in a long link: kept matching, never read (the service names
 * the read path to the device token).
 */
const CHURCH = /^([A-Za-z0-9_-]{16})-[A-Za-z0-9_-]{43}$/

const trimmed = (url: string) => url.replace(/\/+$/, '')

/**
 * A long link's fragment, `#c=<churchId>-<pathSecret>&t=<deviceToken>`
 * plus `&p=<pcSignalId>`, `&r=<signaling relay>` and `&s=<sync service>`
 * when given (the relay is the sync service unless named; no service: the
 * legacy backend, as released versions mean it).
 */
function parseLongLink(params: URLSearchParams): JoinLink | null {
  const churchId = params.get('c')?.match(CHURCH)?.[1]
  const token = params.get('t')
  const serviceUrl = params.get('s') ?? DEFAULT_SYNC_SERVICE_URL
  const relayUrl = params.get('r') ?? serviceUrl
  if (!churchId || !token) return null
  if (!isServiceUrl(serviceUrl) || !isServiceUrl(relayUrl)) return null
  return {
    serviceUrl: trimmed(serviceUrl),
    churchId,
    token,
    pcSignalId: params.get('p'),
    relayUrl: trimmed(relayUrl),
  }
}

/** A short link's fragment under `/<slug>/join`: `#t=<deviceToken>`, `&s=<sync service>` off the hub's. */
function parseShortLink(
  slug: string,
  params: URLSearchParams,
): ShortJoinLink | null {
  const token = params.get('t')
  const serviceUrl = params.get('s') ?? CURRENT_BACKEND_URL
  if (!token || !isServiceUrl(serviceUrl)) return null
  return { serviceUrl: trimmed(serviceUrl), slug, token }
}

/**
 * The join link a page was opened with, from its fragment (and the
 * church's address, for a short link at `/<slug>/join`); null when it
 * isn't one. A long link reads the same under any path.
 */
export function parseJoinLink(
  hash: string,
  slug: string | null = null,
): JoinLink | ShortJoinLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.has('c') || !slug) return parseLongLink(params)
  return parseShortLink(slug, params)
}

/** Whether a join link names its church by its address. */
export const isShortJoinLink = (
  link: JoinLink | ShortJoinLink,
): link is ShortJoinLink => 'slug' in link
