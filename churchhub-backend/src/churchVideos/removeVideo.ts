import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { publishVideoMessage } from './publishVideoMessage'
import { updateChurchVideos } from './updateChurchVideos'
import { videoChannels } from './videoKeys'
import { readVideoRecord, saveVideoRecord } from './videoRecord'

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
  const record = await readVideoRecord(store, id)
  if (record?.churchId !== churchId || !record.video) throw new SyncError(404, 'not_found', 'No such video')
  // Marked first: a change the church PC sends meanwhile is refused.
  await saveVideoRecord(store, id, churchId, null)
  await updateChurchVideos(store, churchId, (videos) => ({
    ...videos,
    videos: videos.videos.filter((video) => video.id !== id),
  }))
  const message = { type: 'removed', id } as const
  await Promise.all([
    publishVideoMessage(hub, videoChannels.video(id), message),
    publishVideoMessage(hub, videoChannels.page(churchId), message),
  ])
}
