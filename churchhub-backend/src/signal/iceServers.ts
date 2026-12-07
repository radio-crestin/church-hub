import type { Bindings } from '../types'

/** What a peer configures its RTCPeerConnection with (RTCIceServer). */
export interface IceServer {
  urls: string[]
  username?: string
  credential?: string
}

/**
 * Free public STUN servers, from three operators so one down doesn't leave a
 * peer without its public address. Browsers ask them all; the PC's werift
 * asks the first.
 */
export const DEFAULT_STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun.cloudflare.com:3478',
  'stun:stun1.l.google.com:19302',
]
/** How long TURN credentials last by default: a long service and more. */
const DEFAULT_TURN_TTL_SECONDS = 8 * 3600

const list = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

/** Whether this relay hands out TURN credentials (TURN_URLS and TURN_SECRET). */
export const offersTurn = (env: Bindings) =>
  list(env.TURN_URLS).length > 0 && !!env.TURN_SECRET

/** Seconds the ICE servers (TURN credentials) handed out now stay valid. */
export function iceServersTtl(env: Bindings): number {
  const ttl = Number(env.TURN_TTL_SECONDS)
  return Number.isInteger(ttl) && ttl > 0 ? ttl : DEFAULT_TURN_TTL_SECONDS
}

/**
 * Short-lived TURN credentials in coturn's REST scheme (`use-auth-secret`,
 * the same `static-auth-secret` as TURN_SECRET): the username is the expiry
 * (Unix seconds) and a random id, the password base64(HMAC-SHA1(secret,
 * username)). The TURN server checks them without asking anyone; the secret
 * never leaves this service.
 */
async function turnCredentials(secret: string, ttl: number, now: number) {
  const id = crypto.randomUUID().slice(0, 8)
  const username = `${Math.floor(now / 1000) + ttl}:${id}`
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(username)
  )
  const credential = btoa(String.fromCharCode(...new Uint8Array(signature)))
  return { username, credential }
}

/**
 * The ICE servers a peer of a room connects with: public STUN (STUN_URLS
 * replaces the defaults), plus, when `withTurn` and this relay offers it,
 * the TURN server with credentials of its own.
 */
export async function iceServersFor(
  env: Bindings,
  withTurn: boolean,
  now = Date.now()
): Promise<IceServer[]> {
  const stun = list(env.STUN_URLS)
  const servers: IceServer[] = [
    { urls: stun.length ? stun : DEFAULT_STUN_URLS },
  ]
  if (withTurn && offersTurn(env)) {
    servers.push({
      urls: list(env.TURN_URLS),
      ...(await turnCredentials(
        env.TURN_SECRET as string,
        iceServersTtl(env),
        now
      )),
    })
  }
  return servers
}
