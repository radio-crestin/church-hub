import { churchPrefix } from '../churchPrefix'
import type { Bucket } from '../createBucket'
import { HEAD_CACHE_CONTROL } from '../publishHead'
import type { ChurchState } from '../state/ChurchState'
import { SyncError } from '../SyncError'
import { type MediaIndex, mediaIndexKey, mediaKey, readMediaIndex } from './mediaIndex'
import { stagedMediaKey } from './stagedMediaKey'

/** A deleted file's object stays this long, for devices still showing it. */
export const PURGE_AFTER_SECONDS = 7 * 24 * 3600
/** A deletion is remembered this long, for devices that were off meanwhile. */
export const FORGET_DELETED_AFTER_SECONDS = 90 * 24 * 3600
/**
 * What an upload left goes this long after its URL expired (an upload that
 * started in time may still be arriving, even of a file listed meanwhile).
 */
export const PURGE_UNLISTED_AFTER_SECONDS = 3600
const MAX_ATTEMPTS = 5

const now = () => Math.floor(Date.now() / 1000)

/**
 * Ages the deletions and the uploads (in place): objects no live id shares
 * after the grace period (`purge`), and the uploads whose URL expired a
 * while ago (`expired`; in `purge` too when never listed), are returned, to
 * delete once the index is saved; deletions older than the memory period
 * are forgotten, but a built-in file's (no hash) is kept for good.
 */
function ageDeletions(index: MediaIndex, at: number): { purge: Set<string>; expired: string[] } {
  const live = new Set(Object.values(index.media).map((entry) => entry.hash))
  const purge = new Set<string>()
  const expired: string[] = []
  for (const [hash, pending] of Object.entries(index.pending)) {
    if (at - pending.expiresAt <= PURGE_UNLISTED_AFTER_SECONDS) continue
    delete index.pending[hash]
    expired.push(hash)
    if (!live.has(hash)) purge.add(hash)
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
  return { purge, expired }
}

/**
 * Applies `change` to the church's media index and saves it, again on a
 * fresh copy when another write got there first. `change` mutates the
 * index it is given (or throws to refuse); unchanged, nothing is written.
 */
export async function updateMediaIndex<T>(
  bucket: Bucket,
  state: Pick<ChurchState, 'id' | 'pathSecret'>,
  change: (index: MediaIndex) => T
): Promise<{ index: MediaIndex; result: T }> {
  const prefix = churchPrefix(state.id, state.pathSecret)
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { index, etag } = await readMediaIndex(bucket, prefix)
    const before = JSON.stringify(index)
    const result = change(index)
    const { purge, expired } = ageDeletions(index, now())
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
    for (const hash of expired) await bucket.delete(stagedMediaKey(state.id, hash))
    return { index, result }
  }
  throw new SyncError(409, 'conflict', 'The media index changed too often; try again')
}
