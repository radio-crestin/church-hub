import type { Context } from 'hono'
import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { serveEventStream } from '../utils/serveEventStream'
import { followChannel } from './followChannel'
import { readPublicVideo } from './readPublicVideo'
import type { PublicVideo } from './types'
import { videoChannels } from './videoKeys'

/**
 * A watch page's or an embed's live stream: the video as it is now, then
 * each change of it (`video`), until it is taken off the hub (`end`).
 */
export function streamVideo(
  c: Context,
  store: SyncStore,
  hub: SharedScreenHub,
  id: string
): Response {
  return serveEventStream(c, (sink) => {
    let church: string | null = null
    const send = (video: PublicVideo) => sink.send('video', JSON.stringify(video))
    const end = async () => {
      await sink.send('end', '{}')
      sink.close()
    }
    const sendNow = async () => {
      try {
        const video = await readPublicVideo(store, id)
        church = video.church
        await send(video)
      } catch (error) {
        if (!(error instanceof SyncError && error.status === 404)) throw error
        await end()
      }
    }
    // Each change comes whole: thousands of open pages read nothing again.
    return followChannel(hub, videoChannels.video(id), sink, sendNow, async (message) => {
      if (message.type === 'watched') await send({ ...message.video, church })
      if (message.type === 'removed') await end()
    })
  })
}
