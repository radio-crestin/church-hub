import {
  type CloudIdentity,
  getCloudIdentity,
} from '../sync/cloud/cloudIdentityStore'
import {
  serviceError,
  syncServiceRequest,
} from '../sync/cloud/syncServiceRequest'

/** A call about the church's videos to the hub; throws `cloud_sync_off` without it, or the hub's refusal. */
export async function hubVideosRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<{ identity: CloudIdentity; body: T }> {
  const identity = await getCloudIdentity()
  if (!identity) throw new Error('cloud_sync_off')
  const response = await syncServiceRequest<T>(
    { serviceUrl: identity.serviceUrl, identity },
    method,
    path,
    body,
  )
  if (response.status >= 400) throw serviceError(response)
  return { identity, body: response.body }
}
