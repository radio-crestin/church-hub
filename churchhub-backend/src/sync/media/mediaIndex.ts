import type { Bucket } from '../createBucket'

/** A file readers find under its id: `<prefix>/media/<hash>`. */
export interface MediaEntry {
  hash: string
  size: number
  type: string
  /** Unix seconds; absent on entries listed before it was kept. */
  createdAt?: number
  /** The name it was uploaded with ("Botez 2026.jpg"); absent on older entries. */
  name?: string
}

/** An id deleted from the gallery, kept so no device brings it back. */
export interface DeletedMedia {
  /** Its object's content; none for a built-in file, which has no object. */
  hash?: string
  deletedAt: number
  /** Its object is gone (no live id shared it after the grace period). */
  purged?: true
}

/** A presigned upload not listed yet: counted against the church's storage. */
export interface PendingUpload {
  size: number
  type: string
  /** Unix seconds the presigned URL stops working. */
  expiresAt: number
}

/**
 * `<prefix>/media/index.json`: the church's uploaded media, by id. Written
 * only by this service, compare-and-swap; readers read `media` (as before
 * version 2) and devices delete their copies of the `deleted` ids.
 * `pending`: uploads handed out and not listed yet, by hash, so an object
 * uploaded and never listed still counts, and goes once its URL expired.
 */
export interface MediaIndex {
  version: 2
  media: Record<string, MediaEntry>
  deleted: Record<string, DeletedMedia>
  pending: Record<string, PendingUpload>
}

/** `<prefix>/media/<sha256>`: one object per content, shared by its ids. */
export const mediaKey = (prefix: string, hash: string) => `${prefix}/media/${hash}`
export const mediaIndexKey = (prefix: string) => `${prefix}/media/index.json`

export async function readMediaIndex(
  bucket: Bucket,
  prefix: string
): Promise<{ index: MediaIndex; etag: string | null }> {
  const object = await bucket.get(mediaIndexKey(prefix))
  if (!object) {
    return { index: { version: 2, media: {}, deleted: {}, pending: {} }, etag: null }
  }
  const stored = JSON.parse(new TextDecoder().decode(object.bytes)) as Partial<MediaIndex>
  return {
    index: {
      version: 2,
      media: stored.media ?? {},
      deleted: stored.deleted ?? {},
      pending: stored.pending ?? {},
    },
    etag: object.etag,
  }
}
