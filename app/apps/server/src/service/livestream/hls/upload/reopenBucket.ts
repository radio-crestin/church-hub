import type { HlsUpload } from './types'
import { createLogger } from '../../../../utils/logger'
import { openBucket } from '../../../s3-storage'
import { getHlsConfig } from '../config/getHlsConfig'

const logger = createLogger('hls-upload')

/**
 * Takes keys saved since the stream started (a corrected secret, a new
 * access key), when they are for the same place: endpoint, bucket and
 * folder unchanged. Returns whether it did.
 */
export function reopenBucket(upload: HlsUpload): boolean {
  const config = getHlsConfig()
  const { storage } = upload
  if (!config?.secretAccessKey) return false
  const samePlace =
    config.endpoint === storage.endpoint &&
    config.bucket === storage.bucket &&
    config.pathPrefix === storage.pathPrefix
  const newKeys =
    config.accessKeyId !== storage.accessKeyId ||
    config.secretAccessKey !== storage.secretAccessKey ||
    config.region !== storage.region
  if (!samePlace || !newKeys) return false
  upload.storage = { ...storage, ...config }
  upload.bucket = openBucket(upload.storage, upload.session.folder)
  logger.info(`${upload.session.folder}: uploading with the keys saved now`)
  return true
}
