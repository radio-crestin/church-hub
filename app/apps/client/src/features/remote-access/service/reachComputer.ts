import { onPhoneSleep, untilShown } from '~/features/phone-sleep'
import { apiFetch } from '~/utils/apiFetch'
import { createLogger } from '~/utils/logger'
import { getRemotePairing, type RemotePairing } from './remotePairing'
import { waitBeforeRetry } from './waitBeforeRetry'
import type { Tunnel } from '../tunnel/createTunnel'
import { installTunnel } from '../tunnel/installTunnel'
import { openTunnel } from '../tunnel/openTunnel'
import { setTunnelOpen } from '../tunnel/tunnelState'

const logger = createLogger('remote-access')

/** On the church Wi-Fi the computer answers well within this. */
const DIRECT_MS = 2500
/** How long the direct check runs alone before the tunnel starts too. */
const LAN_HEAD_START_MS = 800
/** After the tunnel drops, tries again after 1 s, 2 s, 4 s … at most 30 s. */
const RETRY_FIRST_MS = 1000
const RETRY_MAX_MS = 30_000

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
 * Routes the app's traffic through `tunnel`, and reconnects once it
 * closes; or starts the app over (`startOverOnClose`), which signs in
 * again on a computer that may have restarted meanwhile. Long in the
 * background (onPhoneSleep), the phone closes it, and opens a new one once
 * shown: no WebRTC keeping the radio awake in a pocket.
 */
function useTunnel(
  tunnel: Tunnel,
  apiUrl: string,
  pairing: RemotePairing,
  startOverOnClose = false,
) {
  installTunnel(tunnel, new URL(apiUrl).origin)
  let asleep = false
  const stopWatching = onPhoneSleep({
    sleep: () => {
      asleep = true
      tunnel.close()
    },
    wake: () => {},
  })
  tunnel.onClose(() => {
    stopWatching()
    setTunnelOpen(false)
    if (asleep) {
      logger.info('In the background: the tunnel opens again once shown')
      void untilShown().then(() => reconnect(apiUrl, pairing, startOverOnClose))
      return
    }
    if (startOverOnClose) {
      logger.warn('Tunnel closed; starting over')
      window.location.reload()
      return
    }
    logger.warn('Tunnel closed; reconnecting')
    void reconnect(apiUrl, pairing)
  })
}

/**
 * Opens a new tunnel in place of the one that closed, keeping the app as it
 * is (its WebSockets reconnect through the new one). Back on the church
 * Wi-Fi, the app starts over on the computer's own address instead.
 */
async function reconnect(
  apiUrl: string,
  pairing: RemotePairing,
  startOverOnClose = false,
) {
  for (let attempt = 0; ; attempt++) {
    if (await answersDirectly(apiUrl)) {
      window.location.reload()
      return
    }
    try {
      useTunnel(await openTunnel(pairing), apiUrl, pairing, startOverOnClose)
      logger.info('Reconnected to the computer over the internet')
      return
    } catch (error) {
      logger.warn('Reconnecting failed; trying again', error)
    }
    await waitBeforeRetry(Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** attempt))
  }
}

/**
 * The phone app at start-up: the computer's own address when it answers (on
 * the church Wi-Fi, with or without Church Hub's backend), else the WebRTC
 * tunnel when the phone was paired with remote access on, tried alongside.
 * Resolves once the app can talk to the computer, or when neither way
 * works (the app then shows that it can't connect). A phone joined by an
 * invite starts over when the tunnel closes (`startOverOnClose`).
 */
export async function reachComputer(
  apiUrl: string,
  { startOverOnClose = false } = {},
): Promise<void> {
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
    useTunnel(await opening, apiUrl, pairing, startOverOnClose)
    logger.info('Connected to the computer over the internet')
  } catch (error) {
    logger.warn('The computer is not reachable from here', error)
  }
}
