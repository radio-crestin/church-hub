import { findAtAddress } from '~/features/direct-link/service/findAtAddress'
import { openComputerTunnel } from '~/features/direct-link/service/openComputerTunnel'
import { readLinkNow } from '~/features/direct-link/service/readLinkNow'
import {
  isShortLived,
  renewSignIn,
} from '~/features/direct-link/service/renewSignIn'
import {
  getStoredLink,
  storeLink,
} from '~/features/direct-link/service/storedLink'
import type { ComputerWays } from '~/features/direct-link/types'
import { onPhoneSleep, untilShown } from '~/features/phone-sleep'
import {
  getStoredUserToken,
  isTunnelAddress,
  setStoredUserToken,
} from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import { getRemotePairing } from './remotePairing'
import { requireReady } from './requireReady'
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

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** Every way the phone knows to its computer now. */
const waysNow = (): ComputerWays => ({
  link: getStoredLink(),
  relay: getRemotePairing(),
})

/**
 * Routes the app's traffic through `tunnel`, and reconnects once it
 * closes; or starts the app over (`startOverOnClose`), which signs in
 * again on a computer that may have restarted meanwhile. Long in the
 * background (onPhoneSleep), the phone closes it, and opens a new one once
 * shown: no WebRTC keeping the radio awake in a pocket.
 */
export function useTunnel(
  tunnel: Tunnel,
  apiUrl: string,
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
      void untilShown().then(() => reconnect(apiUrl, startOverOnClose))
      return
    }
    if (startOverOnClose) {
      logger.warn('Tunnel closed; starting over')
      window.location.reload()
      return
    }
    logger.warn('Tunnel closed; reconnecting')
    void reconnect(apiUrl)
  })
}

/**
 * Opens a new tunnel in place of the one that closed, keeping the app as it
 * is (its WebSockets reconnect through the new one). A computer from before
 * the network was encrypted, back on its Wi-Fi, is talked to directly again:
 * the app starts over there.
 */
async function reconnect(
  apiUrl: string,
  startOverOnClose = false,
): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    const ways = waysNow()
    if (!ways.link && (await findAtAddress(apiUrl, DIRECT_MS)) === 'open') {
      window.location.reload()
      return
    }
    try {
      useTunnel(await openComputerTunnel(ways), apiUrl, startOverOnClose)
      logger.info('Connected to the computer again')
      return
    } catch (error) {
      logger.warn('Reconnecting failed; trying again', error)
    }
    await waitBeforeRetry(Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** attempt))
  }
}

/**
 * The computer of a phone paired before the network was encrypted: `open`,
 * it still is from before, or the connection to it, encrypted. Asked at its
 * address on the church Wi-Fi, a short while alone, then beside the relay
 * the phone may know too (away from the church, nothing answers there).
 */
async function meetComputer(apiUrl: string): Promise<'open' | Tunnel> {
  const relay = getRemotePairing()
  const looking = findAtAddress(apiUrl, DIRECT_MS)
  const early = await Promise.race([looking, sleep(LAN_HEAD_START_MS)])
  const introduced = relay && !early ? openTunnel(relay) : null
  // Awaited below; until then a failure isn't unhandled.
  introduced?.catch(() => {})
  const found = early ?? (await looking)
  if (found === 'open' || found) {
    void introduced?.then((tunnel) => tunnel.close()).catch(() => {})
    if (found === 'open') return 'open'
    storeLink(found)
    return openComputerTunnel({ link: found, relay })
  }
  if (!introduced) throw new Error('Nothing answers at its address')
  return introduced
}

/**
 * Keeps what the computer says of itself now (its addresses change), and a
 * sign-in of the phone's own in place of one others may have read, or a
 * code's, which ends in minutes.
 */
async function settleIn(tunnel: Tunnel): Promise<void> {
  const token = getStoredUserToken()
  if (!token) return
  const { link, renew } = await readLinkNow(tunnel, token)
  const known = getStoredLink()
  if (link && (!known || known.fingerprint === link.fingerprint)) {
    storeLink(link)
  }
  if (!renew && !isShortLived(token)) return
  const renewed = await renewSignIn(tunnel, token)
  if (renewed) setStoredUserToken(renewed)
}

/**
 * Whether the app may open before it reaches the computer: one this phone
 * talked to encrypted before, with a sign-in that lasts.
 */
export function mayOpenBeforeComputer(apiUrl: string): boolean {
  const token = getStoredUserToken()
  const isKnown = getStoredLink() !== null || isTunnelAddress(apiUrl)
  return isKnown && token !== null && !isShortLived(token)
}

/** One try to reach the computer this phone knows, ready to answer; it fails when it isn't. */
export async function openKnownComputer(apiUrl: string): Promise<Tunnel> {
  const tunnel = await openComputerTunnel(waysNow())
  try {
    await requireReady(tunnel, apiUrl)
    await settleIn(tunnel)
    return tunnel
  } catch (error) {
    tunnel.close()
    throw error
  }
}

/**
 * The phone app at start-up: the computer, encrypted, on the church Wi-Fi
 * (with or without internet) or through the relay from anywhere; one from
 * before the network was encrypted as it always was. Resolves once the app
 * can talk to the computer, or when no way works (the app then shows that it
 * can't connect). A phone joined by an invite starts over when the tunnel
 * closes (`startOverOnClose`).
 */
export async function reachComputer(
  apiUrl: string,
  { startOverOnClose = false } = {},
): Promise<void> {
  const ways = waysNow()
  const isKnown = ways.link !== null || isTunnelAddress(apiUrl)
  try {
    const met = isKnown
      ? await openComputerTunnel(ways)
      : await meetComputer(apiUrl)
    if (met === 'open') return
    await settleIn(met)
    useTunnel(met, apiUrl, startOverOnClose)
    logger.info('Connected to the computer')
  } catch (error) {
    logger.warn('The computer is not reachable from here', error)
  }
}
