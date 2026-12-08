import { describeScreenLinkEndpoints } from './describeScreenLinkEndpoints'
import type { ScreenLinkReach } from './types'

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 2048

/**
 * Where the new link's device reaches the screen: the reach the page sent
 * (a phone hosting it, with the PC's room to try first), else this PC's
 * room while its remote access is on; null when neither (a link on the
 * church network only).
 */
export function parseScreenLinkReach(body: unknown): ScreenLinkReach | null {
  const sent = (body as { reach?: Record<string, unknown> } | null)?.reach
  if (sent && isText(sent.relay) && isText(sent.room)) {
    return {
      relay: sent.relay,
      room: sent.room,
      pcRoom: isText(sent.pcRoom) ? sent.pcRoom : null,
    }
  }
  const { internet } = describeScreenLinkEndpoints()
  return internet
    ? { relay: internet.relay, room: internet.room, pcRoom: null }
    : null
}
