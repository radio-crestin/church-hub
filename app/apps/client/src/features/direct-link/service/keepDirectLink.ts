import {
  installTunnel,
  setTunnelOpen,
  type Tunnel,
  waitBeforeRetry,
} from '~/features/remote-access'
import { createLogger } from '~/utils/logger'
import { askDoor } from './askDoor'
import { openDirectTunnel } from './openDirectTunnel'

const logger = createLogger('direct-link')

/** After the link drops, tries again after 1 s, 2 s, 4 s … at most 15 s. */
const RETRY_FIRST_MS = 1000
const RETRY_MAX_MS = 15_000

/**
 * The page's traffic goes through `tunnel`, and through a new one once it
 * closes (the computer restarted, the Wi-Fi dropped): the app stays as it is,
 * its sockets reconnecting through the new one.
 */
export function keepDirectLink(tunnel: Tunnel): void {
  installTunnel(tunnel, window.location.origin)
  tunnel.onClose(() => {
    setTunnelOpen(false)
    logger.warn('The direct link closed; reconnecting')
    void reconnect()
  })
}

async function reconnect(): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      const { link } = await askDoor()
      if (!link) throw new Error('The computer gave no way to call it')
      keepDirectLink(await openDirectTunnel(link))
      logger.info('The direct link is back')
      return
    } catch (error) {
      logger.warn('Reconnecting failed; trying again', error)
    }
    await waitBeforeRetry(Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** attempt))
  }
}
