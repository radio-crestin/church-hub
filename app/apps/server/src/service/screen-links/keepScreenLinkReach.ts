import type { ScreenLink, ScreenLinkAddress, ScreenLinkReach } from './types'
import { createLogger } from '../../utils/logger'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { syncServiceRequest } from '../sync/cloud/syncServiceRequest'

const logger = createLogger('screen-links')

/**
 * Has the sync service keep where the link's device reaches its screen, by
 * the hash of its token, so the link carries only the church's address and
 * the token (`<web app>/<slug>/screen/<id>#g=…`). Null when it can't (not
 * connected, an older service, offline): the link then carries the rooms.
 */
export async function keepScreenLinkReach(
  link: ScreenLink,
  reach: ScreenLinkReach,
): Promise<ScreenLinkAddress | null> {
  const identity = await getCloudIdentity()
  if (!identity) return null
  try {
    const response = await syncServiceRequest<{ slug: string }>(
      { serviceUrl: identity.serviceUrl, identity },
      'PUT',
      `/screen-links/${link.tokenHash}`,
      {
        screenId: link.screenId,
        relayUrl: reach.relay,
        room: reach.room,
        pcRoom: reach.pcRoom,
        expiresAt: link.expiresAt,
      },
    )
    if (response.status === 200) {
      return { slug: response.body.slug, serviceUrl: identity.serviceUrl }
    }
    logger.warning(`The link's reach was not kept (HTTP ${response.status})`)
  } catch (error) {
    logger.warning(`The link's reach was not kept: ${(error as Error).message}`)
  }
  return null
}
