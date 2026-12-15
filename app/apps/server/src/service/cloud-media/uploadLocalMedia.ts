import { CloudMediaRefused } from './CloudMediaRefused'
import { hashMediaFile } from './hashMediaFile'
import { markLocalOnly } from './localOnlyMedia'
import { putCloudMedia } from './putCloudMedia'
import { createLogger } from '../../utils/logger'
import { deleteLocalBackgroundMedia } from '../background-media/deleteLocalBackgroundMedia'
import { resolveBackgroundMediaPath } from '../background-media/resolveBackgroundMediaPath'
import type { BackgroundMedia } from '../background-media/types'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'

const logger = createLogger('cloud-media')

const LOCAL_ONLY = new Set(['file_too_large', 'quota_exceeded'])

/**
 * Puts one of this PC's gallery files in the church's storage, under its
 * own id: asks, uploads straight to the bucket, asks again (each step
 * repeats harmlessly after a crash). A file the service refuses for its
 * size or the church's storage stays on this PC only (localOnlyMedia); one
 * deleted from the gallery elsewhere goes here too. True once stored.
 */
export async function uploadLocalMedia(
  identity: CloudIdentity,
  media: BackgroundMedia,
): Promise<boolean> {
  const path = resolveBackgroundMediaPath(media.id)
  const file = {
    id: media.id,
    hash: await hashMediaFile(
      path,
      `${media.id}:${media.size}:${media.createdAt}`,
    ),
    size: media.size,
    type: media.mimeType,
    ...(media.name && { name: media.name }),
  }
  try {
    const first = await putCloudMedia(identity, file)
    if ('upload' in first) {
      const put = await fetch(first.upload.url, {
        method: 'PUT',
        headers: first.upload.headers,
        body: Bun.file(path),
      })
      if (!put.ok) throw new Error(`Media upload failed: ${put.status}`)
      await putCloudMedia(identity, file)
    }
    markLocalOnly(media.id, null)
    logger.info(`Stored ${media.id} in the church's storage`)
    return true
  } catch (error) {
    if (!(error instanceof CloudMediaRefused)) throw error
    // A service from before uploads were kept: nothing to send it.
    if (error.code === 'storage_unavailable') throw error
    if (error.code === 'media_deleted') {
      await deleteLocalBackgroundMedia(media.id)
    } else if (LOCAL_ONLY.has(error.code)) {
      markLocalOnly(media.id, error.code as 'file_too_large' | 'quota_exceeded')
    } else {
      logger.warning(`${media.id} not stored: ${error.code}`)
    }
    return false
  }
}
