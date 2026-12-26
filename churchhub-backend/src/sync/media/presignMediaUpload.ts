import { type Bucket, type PresignedObject, presignedHeaders } from '../createBucket'
import { IMMUTABLE_CACHE_CONTROL } from '../writeSnapshot'

/** How long a presigned upload stays valid. */
export const UPLOAD_TTL_SECONDS = 15 * 60

export interface MediaUpload {
  hash: string
  url: string
  /** The headers the PUT must send (they are signed). */
  headers: Record<string, string>
}

/**
 * A presigned PUT of exactly one file, at `key`: its type, length, content (sha256 checksum) and headers are signed, and it is
 * stored as a download (`attachment`), never a page.
 */
export async function presignMediaUpload(
  bucket: Bucket,
  key: string,
  file: { hash: string; size: number; type: string }
): Promise<MediaUpload> {
  const object: PresignedObject = {
    contentType: file.type,
    contentLength: file.size,
    cacheControl: IMMUTABLE_CACHE_CONTROL,
    contentDisposition: 'attachment',
    sha256: file.hash,
  }
  const url = await bucket.presignPut(key, object, UPLOAD_TTL_SECONDS)
  return { hash: file.hash, url, headers: presignedHeaders(object) }
}
