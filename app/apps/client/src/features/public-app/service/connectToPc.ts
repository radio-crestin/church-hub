import { WEB_APP_API_ORIGIN } from '~/config'
import {
  openTunnel,
  type RemotePairing,
  roomAnnounced,
  type Tunnel,
  tunnelFetch,
} from '~/features/remote-access'
import { setStoredUserToken } from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import type { ChurchBinding } from './churchBinding'

const logger = createLogger('public-app')

/** Signs in on the PC with the device token: that user's session token. */
async function signIn(tunnel: Tunnel, deviceToken: string): Promise<string> {
  const response = await tunnelFetch(
    tunnel,
    new Request(`${WEB_APP_API_ORIGIN}/api/auth/device-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: deviceToken }),
    }),
    null,
  )
  if (!response.ok) throw new Error(`device login: HTTP ${response.status}`)
  const { token } = (await response.json()) as { token: string }
  return token
}

/** Rejects once the relay says the PC's room isn't open; else never settles. */
async function roomClosed({ relay, room }: RemotePairing): Promise<never> {
  if ((await roomAnnounced(relay, room)) === false) {
    throw new Error('The church computer has not announced itself')
  }
  return new Promise<never>(() => {})
}

/**
 * The tunnel to the PC, or a failure as soon as the relay says its room
 * isn't open (remote access off, or the PC gone), instead of waiting out
 * the connection. The relay's answer only ever cuts the wait short: a slow,
 * failed or unknown one leaves the connection to itself.
 */
async function openWhileAnnounced(pairing: RemotePairing): Promise<Tunnel> {
  const opening = openTunnel(pairing)
  try {
    return await Promise.race([opening, roomClosed(pairing)])
  } catch (error) {
    opening.then((tunnel) => tunnel.close()).catch(() => {})
    throw error
  }
}

/**
 * Connects this phone to its church's PC over WebRTC (T-174), signaled in
 * the PC's room on the relay (the join link's `p`), and signs in there as
 * the device's user (kept as the stored user token, sent as X-User-Auth).
 * Null when the PC isn't there (off, or remote access off) or refuses the
 * device: the app then reads the cloud.
 */
export async function connectToPc(
  binding: ChurchBinding,
): Promise<Tunnel | null> {
  if (!binding.pcSignalId) return null
  let tunnel: Tunnel
  try {
    tunnel = await openWhileAnnounced({
      relay: binding.relayUrl,
      room: binding.pcSignalId,
    })
  } catch (error) {
    logger.info('The church computer is not reachable over WebRTC', error)
    return null
  }
  try {
    setStoredUserToken(await signIn(tunnel, binding.token))
    return tunnel
  } catch (error) {
    logger.warn('The church computer refused this device', error)
    tunnel.close()
    return null
  }
}
