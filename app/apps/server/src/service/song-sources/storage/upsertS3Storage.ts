import { getS3Storage } from './getS3Storage'
import { getRawDatabase } from '../../../db'
import {
  resolveS3Storage,
  type S3Storage,
  type S3StorageInput,
} from '../../s3-storage'
import { sealSecret, secretPlaces } from '../../secret-store'

/**
 * Saves the S3 storage. A missing secret keeps the stored one, but only for
 * the same endpoint (resolveS3Storage).
 */
export function upsertS3Storage(input: S3StorageInput): S3Storage {
  const storage = resolveS3Storage(
    input,
    getS3Storage(),
    secretPlaces.s3SecretAccessKey,
  )

  getRawDatabase()
    .query(
      `INSERT INTO song_source_storage (id, endpoint, region, bucket,
         path_prefix, access_key_id, secret_access_key, public_base_url)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint,
         region = excluded.region, bucket = excluded.bucket,
         path_prefix = excluded.path_prefix,
         access_key_id = excluded.access_key_id,
         secret_access_key = excluded.secret_access_key,
         public_base_url = excluded.public_base_url,
         updated_at = unixepoch()`,
    )
    .run(
      storage.endpoint,
      storage.region,
      storage.bucket,
      storage.pathPrefix,
      storage.accessKeyId,
      sealSecret(storage.secretAccessKey, secretPlaces.s3SecretAccessKey),
      storage.publicBaseUrl,
    )
  return storage
}
