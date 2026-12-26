import { openJson } from '../sync/state/openJson'
import { sealJson } from '../sync/state/sealJson'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import type { ChurchVideos } from './types'
import { videoKeys } from './videoKeys'

const CIPHER_INFO = 'church-hub church videos v1'
const MAX_ATTEMPTS = 5

async function readWithEtag(store: SyncStore, churchId: string) {
  const found = await store.states.get(videoKeys.ofChurch(churchId))
  const record: ChurchVideos = found
    ? await openJson<ChurchVideos>(found.bytes, churchId, store.secret, CIPHER_INFO)
    : { videos: [], page: null, storageRequest: null }
  return { record, etag: found?.etag ?? null }
}

/** What the hub keeps of a church's videos; empty before its first one. */
export async function readChurchVideos(store: SyncStore, churchId: string): Promise<ChurchVideos> {
  return (await readWithEtag(store, churchId)).record
}

/**
 * Saves what `change` makes of the church's videos, again on a fresh copy
 * when another write got there first. `change` returns the next record, or
 * the one it was given to write nothing (or throws to refuse).
 */
export async function updateChurchVideos(
  store: SyncStore,
  churchId: string,
  change: (record: ChurchVideos) => ChurchVideos
): Promise<{ before: ChurchVideos; after: ChurchVideos }> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { record: before, etag } = await readWithEtag(store, churchId)
    const after = change(before)
    if (after === before) return { before, after }
    const saved = await store.states.put(
      videoKeys.ofChurch(churchId),
      await sealJson(after, churchId, store.secret, CIPHER_INFO),
      {
        contentType: 'application/octet-stream',
        cacheControl: 'no-store',
        ...(etag === null ? { ifNoneMatch: '*' as const } : { ifMatch: etag }),
      }
    )
    if (saved !== null) return { before, after }
  }
  throw new SyncError(409, 'conflict', 'The videos changed too often; try again')
}
