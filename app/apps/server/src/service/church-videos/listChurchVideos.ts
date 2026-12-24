import { hubVideosRequest } from './hubVideosRequest'
import type { ChurchVideos, HubVideos } from './types'
import { embedUrlOf, videoPageUrlOf, watchUrlOf } from './videoUrls'

/** The church's videos on the hub, newest first, with their addresses. */
export async function listChurchVideos(): Promise<ChurchVideos> {
  const { identity, body } = await hubVideosRequest<HubVideos>('GET', '/videos')
  const { serviceUrl } = identity
  return {
    videos: body.videos.map(({ hlsUrl: _hlsUrl, ...video }) => ({
      ...video,
      watchUrl: watchUrlOf(video.id, serviceUrl),
      embedUrl: embedUrlOf(video.id, serviceUrl),
    })),
    page: body.page && {
      url: videoPageUrlOf(body.page.token, serviceUrl),
      createdAt: body.page.createdAt,
    },
    storageRequest: body.storageRequest,
  }
}
