import { WEB_APP_API_ORIGIN } from '~/config'
import { installTunnel, openTunnel } from '~/features/remote-access'
import { createLogger } from '~/utils/logger'
import type { GuestChatLink } from './chatLinkUrl'
import type { GuestChatServer } from './guestChatApi'

const logger = createLogger('chat')

/**
 * Where a guest's requests go: the computer's own page on the church
 * network, or, from anywhere, a WebRTC tunnel to it through the relay, as
 * screen links reach it. Null when the computer can't be reached (off, or
 * its remote access off). A tunnel that closes reloads the page, which
 * finds the computer again or says it can't.
 */
export async function reachGuestServer(
  link: GuestChatLink,
): Promise<GuestChatServer | null> {
  if (link.kind === 'direct') {
    return { api: window.location.origin, token: link.token }
  }
  try {
    const tunnel = await openTunnel({ relay: link.relay, room: link.room })
    installTunnel(tunnel, WEB_APP_API_ORIGIN)
    tunnel.onClose(() => window.location.reload())
    return { api: WEB_APP_API_ORIGIN, token: link.token }
  } catch (error) {
    logger.info('The church computer is not reachable', error)
    return null
  }
}
