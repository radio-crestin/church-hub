import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { newestThatFit } from './newestThatFit'
import { publishVideoMessage } from './publishVideoMessage'
import type { ChurchVideo } from './types'
import { updateChurchVideos } from './updateChurchVideos'
import { videoChannels, videoKeys } from './videoKeys'
import { saveVideoRecord } from './videoRecord'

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
  await saveVideoRecord(store, video.id, churchId, video)
  const { hlsUrl, ...listed } = video
  const { before, after } = await updateChurchVideos(store, churchId, (record) => ({
    ...record,
    videos: newestThatFit([listed, ...record.videos.filter(({ id }) => id !== video.id)]),
  }))
  const kept = new Set(after.videos.map(({ id }) => id))
  const dropped = [listed, ...before.videos].filter(({ id }) => !kept.has(id))
  await Promise.all(dropped.map(({ id }) => store.states.delete(videoKeys.byId(id))))
  await Promise.all([
    publishVideoMessage(hub, videoChannels.video(video.id), { type: 'watched', video }),
    publishVideoMessage(hub, videoChannels.page(churchId), { type: 'listed', video: listed }),
  ])
}
