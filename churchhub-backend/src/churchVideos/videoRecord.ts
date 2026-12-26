import { openJson } from '../sync/state/openJson'
import { sealJson } from '../sync/state/sealJson'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import type { ChurchVideo } from './types'
import { videoKeys } from './videoKeys'

const CIPHER_INFO = 'church-hub church video v1'
const MAX_ATTEMPTS = 5

/**
 * One video by its public id, on its own: what a visitor asks for costs the
 * same however many videos the church has.
 */
interface VideoRecord {
  churchId: string
  /** Null once the church took it off the hub: its id is never used again. */
  video: ChurchVideo | null
}

async function readWithEtag(store: SyncStore, id: string) {
  const found = await store.states.get(videoKeys.byId(id))
  const record = found && (await openJson<VideoRecord>(found.bytes, id, store.secret, CIPHER_INFO))
  return { record, etag: found?.etag ?? null }
}

export async function readVideoRecord(store: SyncStore, id: string): Promise<VideoRecord | null> {
  return (await readWithEtag(store, id)).record
}

/**
 * Keeps the church's video under its id, or (`video` null) marks it removed
 * for good: the church PC may still publish a change of a video taken off
 * while its livestream ran, and it must not come back. Refuses an id of
 * another church's, and one removed.
 */
export async function saveVideoRecord(
  store: SyncStore,
  id: string,
  churchId: string,
  video: ChurchVideo | null
): Promise<void> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { record, etag } = await readWithEtag(store, id)
    if (record && record.churchId !== churchId) {
      throw new SyncError(409, 'video_id_taken', 'Another church has this video id')
    }
    if (record && !record.video) {
      throw new SyncError(410, 'video_removed', 'This video was taken off the hub')
    }
    const next: VideoRecord = { churchId, video }
    const saved = await store.states.put(
      videoKeys.byId(id),
      await sealJson(next, id, store.secret, CIPHER_INFO),
      {
        contentType: 'application/octet-stream',
        cacheControl: 'no-store',
        ...(etag === null ? { ifNoneMatch: '*' as const } : { ifMatch: etag }),
      }
    )
    if (saved !== null) return
  }
  throw new SyncError(409, 'conflict', 'The video changed too often; try again')
}
