import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { MAX_VIDEOS } from './constants'
import { claimOwner } from './ownerPointer'
import { publishVideoMessage } from './publishVideoMessage'
import type { ChurchVideo } from './types'
import { updateChurchVideos } from './updateChurchVideos'
import { videoChannels, videoKeys } from './videoKeys'

/**
 * Keeps a video the church PC publishes, new or changed (it ended, it has
 * a picture), and pushes it to its open watch pages and to the church's
 * open secret page.
 */
export async function keepVideo(
  store: SyncStore,
  hub: SharedScreenHub | undefined,
  churchId: string,
  video: ChurchVideo
): Promise<void> {
  if (!(await claimOwner(store, videoKeys.byId(video.id), churchId))) {
    throw new SyncError(409, 'video_id_taken', 'Another church has this video id')
  }
  const { before, after } = await updateChurchVideos(store, churchId, (record) => {
    const current = record.videos.find(({ id }) => id === video.id)
    if (JSON.stringify(current) === JSON.stringify(video)) return record
    const videos = [video, ...record.videos.filter(({ id }) => id !== video.id)]
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, MAX_VIDEOS)
    return { ...record, videos }
  })
  if (after === before) return
  const kept = new Set(after.videos.map(({ id }) => id))
  const dropped = before.videos.filter(({ id }) => !kept.has(id))
  await Promise.all(dropped.map(({ id }) => store.states.delete(videoKeys.byId(id))))
  const message = { type: 'video', video } as const
  await Promise.all([
    publishVideoMessage(hub, videoChannels.video(video.id), message),
    publishVideoMessage(hub, videoChannels.page(churchId), message),
  ])
}
