import type { ScreenLink } from './types'
import { createLogger } from '../../utils/logger'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { syncServiceRequest } from '../sync/cloud/syncServiceRequest'

const logger = createLogger('screen-links')

/**
 * Has the sync service forget revoked links' reach (best effort: the
 * server that hosts the screen refuses their token anyway).
 */
export async function forgetScreenLinkReach(
  links: ScreenLink[],
): Promise<void> {
  const identity = await getCloudIdentity()
  if (!identity) return
  for (const link of links) {
    await syncServiceRequest(
      { serviceUrl: identity.serviceUrl, identity },
      'DELETE',
      `/screen-links/${link.tokenHash}`,
    ).catch((error: Error) =>
      logger.warning(
        `A revoked link's reach was not forgotten: ${error.message}`,
      ),
    )
  }
}
