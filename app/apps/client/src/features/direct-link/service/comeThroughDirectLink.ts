import { type Tunnel, waitBeforeRetry } from '~/features/remote-access'
import { takeServerChangedFlag } from '~/features/server-identity/utils/trackServerDatabase'
import { setLoadingError } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import {
  getStoredUserToken,
  setStoredUserToken,
  withholdUserToken,
} from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import { askDoor } from './askDoor'
import { isOpenStreamScreen } from './isOpenStreamScreen'
import { keepTunnelOpen } from './keepTunnelOpen'
import { moveCookieSignIn } from './moveCookieSignIn'
import { openDirectTunnel } from './openDirectTunnel'
import { setOpenPage } from './openPage'
import { openSignInLink, signInLinkToken } from './openSignInLink'
import { showComputerPage } from './showComputerPage'
import type { DirectLink } from '../types'

const logger = createLogger('direct-link')

/** How long the page waits before it tries again by itself. */
const RETRY_MS = 5000

/** Whether this page could have come from a computer elsewhere, unencrypted. */
function mayBeOpen(): boolean {
  const { protocol, hostname } = window.location
  const isThisComputer =
    hostname === 'localhost' ||
    hostname === '[::1]' ||
    /^127(\.\d+){3}$/.test(hostname)
  return protocol === 'http:' && !isThisComputer
}

/** Shows why the link can't open, and tries again by itself. */
async function showUnreachable(error: unknown): Promise<void> {
  logger.warn('The direct link did not open', error)
  const supported = typeof RTCPeerConnection !== 'undefined'
  await new Promise<void>((resolve) => {
    setLoadingError(
      startupText(supported ? 'linkClosed' : 'browserTooOld'),
      startupText(supported ? 'linkClosedHint' : 'browserTooOldHint'),
      { label: startupText('retry'), onClick: resolve },
      undefined,
      false,
    )
    if (supported) void waitBeforeRetry(RETRY_MS).then(resolve)
  })
}

/** The link to the computer, however long it takes to be there. */
async function reachThroughLink(first: DirectLink): Promise<Tunnel> {
  let link: DirectLink | null = first
  for (;;) {
    try {
      if (!link) throw new Error('The computer gave no way to call it')
      return await openDirectTunnel(link)
    } catch (error) {
      await showUnreachable(error)
      // The computer may have restarted, or have another address by now.
      link = await askDoor().then(
        (door) => door.link,
        () => link,
      )
    }
  }
}

/** A new link in place of one that closed: the computer says how, afresh. */
async function openAgain(): Promise<Tunnel> {
  const { link } = await askDoor()
  if (!link) throw new Error('The computer gave no way to call it')
  return openDirectTunnel(link)
}

/** Lets go of a sign-in kept as a cookie, which a livestream screen has no use for. */
async function dropCookie(link: DirectLink): Promise<void> {
  const tunnel = await openDirectTunnel(link)
  await moveCookieSignIn(tunnel).finally(() => tunnel.close())
}

/**
 * Before anything of the app asks the computer: a page that came from its
 * open address (`http://<computer>:3000`, on the church network) goes on
 * through the direct link, encrypted, and brings along whoever was signed in
 * (docs/direct-link.md). A livestream screen stays as it is, for OBS. False
 * when the app has nothing to start here: a sign-in link that no longer
 * works, said on the page, or a page the computer draws itself. True at once for
 * every other page: this computer's own windows, https, the app, the web app.
 */
export async function comeThroughDirectLink(): Promise<boolean> {
  if (!mayBeOpen()) return true
  const { needed, link } = await askDoor()
  if (!needed || !link) return true
  // Open since before the network was encrypted, it loaded again as if
  // another Church Hub had answered it (the server's OPEN_NETWORK_ID): it
  // is the same one, so nothing is said.
  takeServerChangedFlag()
  if (await isOpenStreamScreen()) {
    withholdUserToken()
    // A screen link's sign-in in OBS's saved address: not needed, never sent.
    const { pathname, search } = window.location
    window.history.replaceState(null, '', pathname + search)
    void dropCookie(link).catch((error) =>
      logger.info('No sign-in let go of on this screen', error),
    )
    return true
  }
  setOpenPage()
  const tunnel = await reachThroughLink(link)
  keepTunnelOpen(tunnel, window.location.origin, openAgain)
  if (await showComputerPage()) return false
  const linkToken = signInLinkToken()
  if (linkToken) return openSignInLink(tunnel, linkToken)
  if (!getStoredUserToken()) {
    const moved = await moveCookieSignIn(tunnel)
    if (moved) setStoredUserToken(moved)
  }
  return true
}
