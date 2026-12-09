import type { Bucket } from '../createBucket'
import { HEAD_CACHE_CONTROL } from '../publishHead'
import { SyncError } from '../SyncError'
import { type MediaIndex, mediaIndexKey, mediaKey, readMediaIndex } from './mediaIndex'

/** A deleted file's object stays this long, for devices still showing it. */
export const PURGE_AFTER_SECONDS = 7 * 24 * 3600
/** A deletion is remembered this long, for devices that were off meanwhile. */
export const FORGET_DELETED_AFTER_SECONDS = 90 * 24 * 3600
/**
 * An upload never listed goes this long after its URL expired (an upload
 * that started in time may still be arriving).
 */
export const PURGE_UNLISTED_AFTER_SECONDS = 3600
const MAX_ATTEMPTS = 5

const now = () => Math.floor(Date.now() / 1000)

/**
 * Ages the deletions and the uploads (in place): objects no live id shares
 * after the grace period, and uploads never listed once their URL expired
 * a while ago, are returned (to delete once the index is saved); deletions
 * older than the memory period are forgotten, but a built-in file's (no
 * hash) is kept for good.
 */
function ageDeletions(index: MediaIndex, at: number): string[] {
  const live = new Set(Object.values(index.media).map((entry) => entry.hash))
  const purge = new Set<string>()
  for (const [hash, pending] of Object.entries(index.pending)) {
    if (live.has(hash)) {
      delete index.pending[hash]
    } else if (at - pending.expiresAt > PURGE_UNLISTED_AFTER_SECONDS) {
      delete index.pending[hash]
      purge.add(hash)
    }
  }
  for (const [id, deleted] of Object.entries(index.deleted)) {
    if (!deleted.hash) continue
    if (at - deleted.deletedAt > FORGET_DELETED_AFTER_SECONDS) {
      delete index.deleted[id]
    } else if (!deleted.purged && at - deleted.deletedAt > PURGE_AFTER_SECONDS && !live.has(deleted.hash)) {
      deleted.purged = true
      purge.add(deleted.hash)
    }
  }
  return [...purge]
}

/**
 * Applies `change` to the church's media index and saves it, again on a
 * fresh copy when another write got there first. `change` mutates the
 * index it is given (or throws to refuse); unchanged, nothing is written.
 */
export async function updateMediaIndex<T>(
  bucket: Bucket,
  prefix: string,
  change: (index: MediaIndex) => T
): Promise<{ index: MediaIndex; result: T }> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { index, etag } = await readMediaIndex(bucket, prefix)
    const before = JSON.stringify(index)
    const result = change(index)
    const purge = ageDeletions(index, now())
    if (JSON.stringify(index) === before) return { index, result }
    const saved = await bucket.put(
      mediaIndexKey(prefix),
      new TextEncoder().encode(JSON.stringify(index)),
      {
        contentType: 'application/json',
        cacheControl: HEAD_CACHE_CONTROL,
        ...(etag === null ? { ifNoneMatch: '*' as const } : { ifMatch: etag }),
      }
    )
    if (saved === null) continue
    for (const hash of purge) await bucket.delete(mediaKey(prefix, hash))
    return { index, result }
  }
  throw new SyncError(409, 'conflict', 'The media index changed too often; try again')
}
