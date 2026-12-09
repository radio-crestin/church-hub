import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'
import {
  serviceError,
  syncServiceRequest,
} from '../sync/cloud/syncServiceRequest'

/** Takes a file out of the church's media (the service keeps the id as deleted). */
export async function deleteCloudMedia(
  identity: CloudIdentity,
  id: string,
): Promise<void> {
  const response = await syncServiceRequest(
    { serviceUrl: identity.serviceUrl, identity },
    'DELETE',
    `/media/items/${encodeURIComponent(id)}`,
  )
  if (response.status !== 200) throw serviceError(response)
}
