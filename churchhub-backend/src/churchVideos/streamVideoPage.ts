import type { Context } from 'hono'
import type { SharedScreenHub } from '../sharedScreens/types'
import { readStoredPublicChurch } from '../churchProfile/publicChurch'
import type { SyncStore } from '../sync/state/ChurchState'
import { serveEventStream } from '../utils/serveEventStream'
import { followChannel } from './followChannel'
import { readChurchVideos } from './updateChurchVideos'
import { hashOfToken, videoChannels } from './videoKeys'
import { videosBefore } from './videosBefore'

/**
 * The secret page's live stream: the newest videos (`videos`; the older ones
 * are asked for), then each new or changed one (`video`) and each one gone
 * (`removed`), until its link is replaced or turned off (`end`).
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
    const sendNewest = async () => {
      const [{ videos, page }, church] = await Promise.all([
        readChurchVideos(store, churchId),
        readStoredPublicChurch(store, churchId),
      ])
      if (page?.token !== token) return end()
      await sink.send('videos', JSON.stringify({ church: church?.name ?? null, ...videosBefore(videos) }))
    }
    return followChannel(hub, videoChannels.page(churchId), sink, sendNewest, async (message) => {
      if (message.type === 'listed') await sink.send('video', JSON.stringify(message.video))
      if (message.type === 'removed') await sink.send('removed', JSON.stringify({ id: message.id }))
      if (message.type === 'page-link' && message.opensWith !== (await hashOfToken(token))) await end()
    })
  })
}
