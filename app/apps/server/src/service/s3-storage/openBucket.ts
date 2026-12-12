import { S3Client } from 'bun'

import { joinKey } from './joinKey'
import type { S3ObjectHeaders, S3Storage } from './types'

/** A presigned PUT is used at once: a short life is enough. */
const PRESIGN_SECONDS = 300
/** A video segment of a few MB on a slow upload still fits. */
const PUT_TIMEOUT_MS = 120_000

/**
 * The bucket, addressed by keys relative to a folder under the storage's
 * path prefix, plus that folder's public URL. A write is a presigned PUT
 * (Bun's client sends no Cache-Control), so it carries the object's
 * Content-Type and Cache-Control; it throws when the store refuses it.
 */
export function openBucket(storage: S3Storage, folder: string) {
  const client = new S3Client({
    endpoint: storage.endpoint,
    region: storage.region ?? undefined,
    bucket: storage.bucket,
    accessKeyId: storage.accessKeyId,
    secretAccessKey: storage.secretAccessKey,
  })
  const keyFor = (path: string) => joinKey(storage.pathPrefix, folder, path)

  const write = async (
    path: string,
    body: string | Blob,
    headers: S3ObjectHeaders,
  ): Promise<void> => {
    const url = client.presign(keyFor(path), {
      method: 'PUT',
      expiresIn: PRESIGN_SECONDS,
    })
    const response = await fetch(url, {
      method: 'PUT',
      body,
      headers: {
        'Content-Type': headers.type,
        ...(headers.cacheControl && { 'Cache-Control': headers.cacheControl }),
      },
      signal: AbortSignal.timeout(PUT_TIMEOUT_MS),
    })
    if (!response.ok) {
      throw new Error(`S3 refused ${path}: HTTP ${response.status}`)
    }
  }

  return {
    write,
    delete: (path: string) => client.delete(keyFor(path)),
    publicUrl: (path: string) =>
      `${storage.publicBaseUrl}/${keyFor(path)
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`,
  }
}

export type Bucket = ReturnType<typeof openBucket>
