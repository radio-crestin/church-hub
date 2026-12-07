import { ICE_SERVERS, type IceServer } from './iceServers'
import { log } from '../../utils/fileLogger'

/** The relay answers in well under this; past it, public STUN will do. */
const FETCH_MS = 3000

export interface RoomIceServers {
  iceServers: IceServer[]
  /** When to ask again (ms since epoch): before TURN credentials expire. */
  renewAt: number
}

/**
 * The ICE servers the relay at `base` names for this room (churchhub-backend
 * GET /signal/:secret/ice-servers); this computer uses their STUN
 * (toWeriftConfig). ICE_SERVERS, asked again in a minute, when the relay
 * doesn't answer or is an older one.
 */
export async function fetchIceServers(
  base: string,
  secret: string,
): Promise<RoomIceServers> {
  try {
    const res = await fetch(`${base}/signal/${secret}/ice-servers`, {
      signal: AbortSignal.timeout(FETCH_MS),
    })
    if (res.ok) {
      const { iceServers, ttl } = (await res.json()) as {
        iceServers: IceServer[]
        ttl: number
      }
      // Renewed at half their life, so a peer never gets nearly-expired ones.
      return { iceServers, renewAt: Date.now() + (ttl * 1000) / 2 }
    }
    log('signaling', 'info', 'Relay gave no ICE servers; using public STUN', {
      relay: new URL(base).host,
      status: res.status,
    })
  } catch (error) {
    log('signaling', 'warn', 'ICE servers not fetched; using public STUN', {
      relay: new URL(base).host,
      error: String(error),
    })
  }
  return { iceServers: ICE_SERVERS, renewAt: Date.now() + 60_000 }
}
