import { getCloudIdentity } from './cloudIdentityStore'
import { getSyncServiceUrl } from './getSyncServiceUrl'

/**
 * The sync service the owner signs in through: the one this church syncs
 * with, else the one asked for (`connect` to a self-hosted service), else
 * the default.
 */
export async function ownerServiceUrl(serviceUrl?: string): Promise<string> {
  const identity = await getCloudIdentity()
  return identity?.serviceUrl ?? serviceUrl ?? getSyncServiceUrl()
}
