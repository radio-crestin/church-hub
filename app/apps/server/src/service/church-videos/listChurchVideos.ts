import { hubVideosRequest } from './hubVideosRequest'
import type { ChurchVideos, HubVideos } from './types'
import { embedUrlOf, videoPageUrlOf, watchUrlOf } from './videoUrls'

/**
 * The church's videos on the hub, newest first, with their addresses: the
 * newest few, or the next ones before a time.
 */
export async function listChurchVideos(
  before: string | null,
): Promise<ChurchVideos> {
  const { identity, body } = await hubVideosRequest<HubVideos>(
    'GET',
    before === null
      ? '/videos'
      : `/videos?before=${encodeURIComponent(before)}`,
  )
  const { serviceUrl } = identity
  return {
    videos: body.videos.map((video) => ({
      ...video,
      watchUrl: watchUrlOf(video.id, serviceUrl),
      embedUrl: embedUrlOf(video.id, serviceUrl),
    })),
    hasOlder: body.hasOlder,
    page: body.page && {
      url: videoPageUrlOf(body.page.token, serviceUrl),
      createdAt: body.page.createdAt,
    },
    storageRequest: body.storageRequest,
  }
}
