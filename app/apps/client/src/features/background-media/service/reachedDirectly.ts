import { isMobile, isTauri } from '~/config'
import { goesThroughTunnel } from '~/features/remote-access/tunnel/installTunnel'

/**
 * The browser's own requests (an <img>, an XMLHttpRequest, whose sent bytes
 * can be counted) reach the PC. Never behind the encrypted link, also while
 * it reconnects: they would go outside it, readable on the network.
 */
export const reachedDirectly = () =>
  !goesThroughTunnel() && !(isTauri() && isMobile())
