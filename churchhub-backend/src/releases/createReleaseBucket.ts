import { type BackupBucket, createBackupBucket } from '../backup/storage/createBackupBucket'
import type { Bindings } from '../types'

/**
 * The sync bucket, read and written with the service's own keys: the
 * releases' prefix needs no public read right. Null when it isn't set up.
 */
export function createReleaseBucket(env: Bindings): BackupBucket | null {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = env
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null
  return createBackupBucket({
    endpoint: S3_ENDPOINT,
    presignEndpoint: S3_ENDPOINT,
    bucket: S3_BUCKET,
    region: env.S3_REGION || 'auto',
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
  })
}
