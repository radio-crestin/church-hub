import { sha256Hex } from '../../library/sha256Hex'
import { churchPrefix } from '../churchPrefix'
import { SyncError } from '../SyncError'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { bibleKey } from './bibleIndex'

/** Files one gzipped translation under its content's hash; listed by the next publish. */
export async function storeBible(
  store: SyncStore,
  church: ChurchState,
  hash: string,
  bytes: Uint8Array
): Promise<void> {
  if ((await sha256Hex(bytes)) !== hash) {
    throw new SyncError(400, 'invalid_request', 'The file is not the one its hash names')
  }
  await store.bucket.put(bibleKey(churchPrefix(church.id, church.pathSecret), hash), bytes, {
    contentType: 'application/gzip',
    cacheControl: 'public, max-age=31536000, immutable',
  })
}
