import { createLogger } from '~/utils/logger'

/**
 * How the phone app finds the computer away from the church Wi-Fi: the
 * signaling relay and the computer's room there, read from the pairing QR
 * code's `#remote=<room>&relay=<url>` (Settings > Phones with remote access
 * on). The room id is the public part of the computer's host key (server
 * signaling/hostedRoom): only the computer can host the room, and requests
 * through the tunnel still need the phone's user token.
 */
export interface RemotePairing {
  relay: string
  room: string
}

const logger = createLogger('remote-access')

const STORAGE_KEY = 'church-hub-remote-pairing'

/** https, or a relay on this machine (development and tests). */
function isRelayUrl(relay: string): boolean {
  try {
    const { protocol, hostname } = new URL(relay)
    return (
      protocol === 'https:' ||
      (protocol === 'http:' &&
        (hostname === '127.0.0.1' || hostname === 'localhost'))
    )
  } catch {
    return false
  }
}

/** The pairing in a scanned link's fragment, or null when it has none. */
export function parseRemotePairing(link: string): RemotePairing | null {
  const hash = link.split('#')[1]
  if (!hash) return null
  const params = new URLSearchParams(hash)
  const room = params.get('remote')
  const relay = params.get('relay')
  if (!room || !relay || !isRelayUrl(relay)) return null
  return { room, relay: relay.replace(/\/+$/, '') }
}

/**
 * A phone paired before v0.1.109 kept its room under the wrong name,
 * `secret`: the field is renamed once in what it stored, its value the same.
 * Storage that takes no write leaves it for the next start.
 */
function withRoomNamed(stored: string): string {
  const named = stored.replace('"secret":', '"room":')
  if (named === stored) return stored
  try {
    localStorage.setItem(STORAGE_KEY, named)
  } catch (error) {
    logger.warn('The old pairing could not be rewritten', error)
  }
  return named
}

export function getRemotePairing(): RemotePairing | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored ? (JSON.parse(withRoomNamed(stored)) as RemotePairing) : null
  } catch {
    return null
  }
}

export function keepRemotePairing(pairing: RemotePairing) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pairing))
}

/** Keeps the scanned link's pairing; a link without one forgets the old. */
export function storeRemotePairing(link: string) {
  const pairing = parseRemotePairing(link)
  if (pairing) keepRemotePairing(pairing)
  else localStorage.removeItem(STORAGE_KEY)
}

export function forgetRemotePairing() {
  localStorage.removeItem(STORAGE_KEY)
}
