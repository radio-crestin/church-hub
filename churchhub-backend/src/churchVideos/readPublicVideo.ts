import { readStoredPublicChurch } from '../churchProfile/publicChurch'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { readOwner } from './ownerPointer'
import type { PublicVideo } from './types'
import { readChurchVideos } from './updateChurchVideos'
import { videoKeys } from './videoKeys'

/** The one video an address or an embed opens, or 404. */
export async function readPublicVideo(store: SyncStore, id: string): Promise<PublicVideo> {
  const churchId = await readOwner(store, videoKeys.byId(id))
  const videos = churchId ? (await readChurchVideos(store, churchId)).videos : []
  const video = videos.find((candidate) => candidate.id === id)
  if (!churchId || !video) throw new SyncError(404, 'not_found', 'No such video')
  const church = await readStoredPublicChurch(store, churchId)
  return { ...video, church: church?.name ?? null }
}
