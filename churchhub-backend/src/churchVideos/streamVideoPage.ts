import type { Context } from 'hono'
import type { SharedScreenHub } from '../sharedScreens/types'
import { readStoredPublicChurch } from '../churchProfile/publicChurch'
import type { SyncStore } from '../sync/state/ChurchState'
import { serveEventStream } from '../utils/serveEventStream'
import { followChannel } from './followChannel'
import type { ChurchVideo, ListedVideo } from './types'
import { readChurchVideos } from './updateChurchVideos'
import { videoChannels } from './videoKeys'

const listed = ({ hlsUrl: _hlsUrl, ...video }: ChurchVideo): ListedVideo => video

/**
 * The secret page's live stream: every video at once (`videos`), then each
 * new or changed one (`video`) and each one gone (`removed`), until its
 * link is replaced or turned off (`end`).
 */
export function streamVideoPage(
  c: Context,
  store: SyncStore,
  hub: SharedScreenHub,
  churchId: string,
  token: string
): Response {
  return serveEventStream(c, (sink) => {
    const end = async () => {
      await sink.send('end', '{}')
      sink.close()
    }
    const sendAll = async () => {
      const [record, church] = await Promise.all([
        readChurchVideos(store, churchId),
        readStoredPublicChurch(store, churchId),
      ])
      if (record.page?.token !== token) return end()
      const videos = record.videos.map(listed)
      await sink.send('videos', JSON.stringify({ church: church?.name ?? null, videos }))
    }
    return followChannel(hub, videoChannels.page(churchId), sink, sendAll, (message) => {
      if (message.type === 'video') return sink.send('video', JSON.stringify(listed(message.video)))
      if (message.type === 'removed') return sink.send('removed', JSON.stringify({ id: message.id }))
      // A new link, or none: this page stays only if it was opened with the current one.
      return sendAll()
    })
  })
}
