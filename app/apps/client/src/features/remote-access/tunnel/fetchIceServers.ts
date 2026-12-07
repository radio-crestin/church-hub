import { createLogger } from '~/utils/logger'
import { ICE_SERVERS } from './iceServers'
import { relayFetch } from './relayFetch'

const logger = createLogger('remote-access')

/** The relay answers well within this; past it, public STUN will do. */
const FETCH_MS = 1500
/** Asked again this long before the servers' credentials expire. */
const RENEW_BEFORE_MS = 10 * 60_000

const cache = new Map<string, { iceServers: RTCIceServer[]; until: number }>()

async function fromRelay(
  relay: string,
  room: string,
  hostKey?: string,
): Promise<{ iceServers: RTCIceServer[]; ttl: number } | null> {
  const timeout = new Promise<null>((resolve) =>
    setTimeout(resolve, FETCH_MS, null),
  )
  const fetched = relayFetch(`${relay}/signal/${room}/ice-servers`, {
    headers: hostKey ? { authorization: `Bearer ${hostKey}` } : {},
  }).then((res) => (res.ok ? res.json() : null))
  return Promise.race([fetched, timeout])
}

/**
 * The ICE servers to connect to `room` with: the relay's (public STUN, and
 * its TURN server with credentials when it has one; `hostKey` for the
 * room's host), kept until shortly before they expire. Public STUN when the
 * relay doesn't answer in time or is an older one.
 */
export async function fetchIceServers(
  relay: string,
  room: string,
  hostKey?: string,
): Promise<RTCIceServer[]> {
  const key = `${relay} ${room} ${hostKey ? 'host' : 'device'}`
  const cached = cache.get(key)
  if (cached && Date.now() < cached.until) return cached.iceServers
  try {
    const answer = await fromRelay(relay, room, hostKey)
    if (answer && Array.isArray(answer.iceServers)) {
      const until = Date.now() + answer.ttl * 1000 - RENEW_BEFORE_MS
      cache.set(key, { iceServers: answer.iceServers, until })
      return answer.iceServers
    }
  } catch (error) {
    logger.warn('ICE servers not fetched; using public STUN', error)
  }
  return ICE_SERVERS
}
