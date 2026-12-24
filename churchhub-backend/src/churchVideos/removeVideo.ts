import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { publishVideoMessage } from './publishVideoMessage'
import { updateChurchVideos } from './updateChurchVideos'
import { videoChannels, videoKeys } from './videoKeys'

/**
 * Takes a video off the hub: its watch address and embeds stop, and it
 * leaves the open pages. Its files stay in the church's own storage.
 */
export async function removeVideo(
  store: SyncStore,
  hub: SharedScreenHub | undefined,
  churchId: string,
  id: string
): Promise<void> {
  const { before, after } = await updateChurchVideos(store, churchId, (record) => {
    const videos = record.videos.filter((video) => video.id !== id)
    return videos.length === record.videos.length ? record : { ...record, videos }
  })
  if (after === before) throw new SyncError(404, 'not_found', 'No such video')
  await store.states.delete(videoKeys.byId(id))
  const message = { type: 'removed', id } as const
  await Promise.all([
    publishVideoMessage(hub, videoChannels.video(id), message),
    publishVideoMessage(hub, videoChannels.page(churchId), message),
  ])
}
