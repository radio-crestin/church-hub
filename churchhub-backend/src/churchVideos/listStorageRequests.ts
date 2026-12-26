import { churchName } from '../sync/members/churchName'
import type { SyncStore } from '../sync/state/ChurchState'
import { readChurch } from '../sync/state/readChurch'
import { SyncError } from '../sync/SyncError'
import type { StorageRequest } from './types'
import { readChurchVideos, updateChurchVideos } from './updateChurchVideos'
import { videoKeys } from './videoKeys'

export interface WaitingStorageRequest extends StorageRequest {
  churchId: string
  /** The church's name, or its PC's before it is named. */
  church: string
}

/** The churches waiting for storage, oldest first (the admin panel's list). */
export async function listStorageRequests(store: SyncStore): Promise<WaitingStorageRequest[]> {
  const prefix = videoKeys.storageRequests
  const ids = (await store.states.list(prefix)).map((key) => key.slice(prefix.length).replace(/\.json$/, ''))
  const waiting = await Promise.all(
    ids.map(async (churchId) => {
      const [{ storageRequest }, church] = await Promise.all([
        readChurchVideos(store, churchId),
        readChurch(store, churchId),
      ])
      if (!storageRequest || storageRequest.doneAt !== null || !church) return null
      return { ...storageRequest, churchId, church: churchName(church.state) }
    })
  )
  return waiting
    .filter((request) => request !== null)
    .sort((a, b) => a.requestedAt - b.requestedAt)
}

/** An admin gave the church its storage: the request leaves the list. */
export async function finishStorageRequest(store: SyncStore, churchId: string): Promise<StorageRequest> {
  const { after } = await updateChurchVideos(store, churchId, (record) => {
    if (!record.storageRequest) throw new SyncError(404, 'not_found', 'This church asked for no storage')
    if (record.storageRequest.doneAt !== null) return record
    return { ...record, storageRequest: { ...record.storageRequest, doneAt: Date.now() } }
  })
  await store.states.delete(videoKeys.storageRequest(churchId))
  return after.storageRequest as StorageRequest
}
