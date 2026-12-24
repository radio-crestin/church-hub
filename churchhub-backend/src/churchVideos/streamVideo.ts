import type { Context } from 'hono'
import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { serveEventStream } from '../utils/serveEventStream'
import { followChannel } from './followChannel'
import { readPublicVideo } from './readPublicVideo'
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
    const sendNow = async () => {
      try {
        await sink.send('video', JSON.stringify(await readPublicVideo(store, id)))
      } catch (error) {
        if (!(error instanceof SyncError && error.status === 404)) throw error
        await sink.send('end', '{}')
        sink.close()
      }
    }
    return followChannel(hub, videoChannels.video(id), sink, sendNow, sendNow)
  })
}
