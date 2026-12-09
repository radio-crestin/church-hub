import { CloudMediaRefused } from './CloudMediaRefused'
import type { CloudMediaPut } from './types'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'
import {
  serviceError,
  syncServiceRequest,
} from '../sync/cloud/syncServiceRequest'

export interface CloudMediaFile {
  hash: string
  size: number
  type: string
  /** The church PC's own id; other devices' files get one from the service. */
  id?: string
}

/**
 * Asks the service to put a file in the church's media
 * (`POST media/items`): listed at once when the church has its content, or
 * a presigned upload to send it with, then ask again. A refusal (too
 * large, storage full, deleted, another type) throws CloudMediaRefused.
 */
export async function putCloudMedia(
  identity: CloudIdentity,
  file: CloudMediaFile,
): Promise<CloudMediaPut> {
  const response = await syncServiceRequest<CloudMediaPut>(
    { serviceUrl: identity.serviceUrl, identity },
    'POST',
    '/media/items',
    file,
  )
  if (response.status === 200) return response.body
  if (response.status >= 400 && response.status < 500 && response.body.code) {
    const {
      error: _error,
      code,
      ...details
    } = response.body as {
      error?: string
      code: string
    } & Record<string, unknown>
    throw new CloudMediaRefused(response.status, code, details)
  }
  throw serviceError(response)
}
