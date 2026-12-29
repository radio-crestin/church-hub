import {
  installTunnel,
  setTunnelOpen,
  type Tunnel,
  waitBeforeRetry,
} from '~/features/remote-access'
import { createLogger } from '~/utils/logger'

const logger = createLogger('direct-link')

/** After the connection drops, tries again after 1 s, 2 s, 4 s … at most 15 s. */
const RETRY_FIRST_MS = 1000
const RETRY_MAX_MS = 15_000

/**
 * The page's traffic to `apiOrigin` goes through `tunnel`, and through the
 * one `reopen` gives once it closes (the computer restarted, the Wi-Fi
 * dropped): the app stays as it is, its sockets reconnecting through it.
 */
export function keepTunnelOpen(
  tunnel: Tunnel,
  apiOrigin: string,
  reopen: () => Promise<Tunnel>,
): void {
  installTunnel(tunnel, apiOrigin)
  tunnel.onClose(() => {
    setTunnelOpen(false)
    logger.warn('The connection to the computer closed; reconnecting')
    void reconnect(apiOrigin, reopen)
  })
}

async function reconnect(
  apiOrigin: string,
  reopen: () => Promise<Tunnel>,
): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      keepTunnelOpen(await reopen(), apiOrigin, reopen)
      logger.info('Connected to the computer again')
      return
    } catch (error) {
      logger.warn('Reconnecting failed; trying again', error)
    }
    await waitBeforeRetry(Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** attempt))
  }
}
