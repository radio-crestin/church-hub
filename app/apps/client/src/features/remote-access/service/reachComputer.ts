import { apiFetch } from '~/utils/apiFetch'
import { createLogger } from '~/utils/logger'
import { getRemotePairing } from './remotePairing'
import { installTunnel } from '../tunnel/installTunnel'
import { openTunnel } from '../tunnel/openTunnel'
import { setTunnelOpen } from '../tunnel/tunnelState'

const logger = createLogger('remote-access')

/** On the church Wi-Fi the computer answers well within this. */
const DIRECT_MS = 2500
/** After the tunnel drops, try again (the app starts over). */
const RECONNECT_MS = 3000

/** How long the direct check runs alone before the tunnel starts too. */
const LAN_HEAD_START_MS = 800

/** Whether `check` came out true within `ms` (false if not yet). */
function answersWithin(check: Promise<boolean>, ms: number) {
  return Promise.race([
    check,
    new Promise<false>((resolve) => setTimeout(() => resolve(false), ms)),
  ])
}

async function answersDirectly(apiUrl: string): Promise<boolean> {
  try {
    const res = await apiFetch(`${apiUrl}/ping`, {
      signal: AbortSignal.timeout(DIRECT_MS),
    })
    return res.ok
  } catch {
    return false
  }
}

/**
 * The phone app at start-up: the computer's own address when it answers (on
 * the church Wi-Fi, with or without Church Hub's backend), else the WebRTC
 * tunnel when the phone was paired with remote access on, tried alongside.
 * Resolves once the app can talk to the computer, or when neither way
 * works (the app then shows that it can't connect).
 */
export async function reachComputer(apiUrl: string): Promise<void> {
  const pairing = getRemotePairing()
  if (!pairing) return
  const direct = answersDirectly(apiUrl)
  // On the church Wi-Fi the computer answers at once; past a short head
  // start the tunnel is opened alongside, so a phone away from the church
  // doesn't wait for the direct check to give up first. Direct wins.
  if (await answersWithin(direct, LAN_HEAD_START_MS)) return
  const opening = openTunnel(pairing)
  if (await direct) {
    void opening.then((tunnel) => tunnel.close()).catch(() => {})
    return
  }
  try {
    const tunnel = await opening
    installTunnel(tunnel, new URL(apiUrl).origin)
    logger.info('Connected to the computer over the internet')
    tunnel.onClose(() => {
      setTunnelOpen(false)
      logger.warn('Tunnel closed; starting over')
      setTimeout(() => window.location.reload(), RECONNECT_MS)
    })
  } catch (error) {
    logger.warn('The computer is not reachable from here', error)
  }
}
