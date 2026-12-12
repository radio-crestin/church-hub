import { youtubeApiFetch } from './client'
import { getYouTubeConfig } from './config'

interface LiveStreamsAnswer {
  items?: {
    cdn?: { ingestionInfo?: { ingestionAddress?: string; streamName?: string } }
  }[]
}

/**
 * Where Church Hub's FFmpeg sends a broadcast's video: the RTMP address of
 * the liveStream bound to it (its stream key), or the one the YouTube
 * settings bind, else null. The URL carries the stream key: a secret, never
 * logged and never sent to a client.
 */
export async function getIngestionUrl(
  broadcastId: string,
): Promise<string | null> {
  const broadcast = await youtubeApiFetch<{
    items?: { contentDetails?: { boundStreamId?: string } }[]
  }>('liveBroadcasts', { part: 'contentDetails', id: broadcastId })
  const streamId =
    broadcast.items?.[0]?.contentDetails?.boundStreamId ??
    (await getYouTubeConfig()).streamKeyId
  if (!streamId) return null

  const streams = await youtubeApiFetch<LiveStreamsAnswer>('liveStreams', {
    part: 'cdn',
    id: streamId,
  })
  const info = streams.items?.[0]?.cdn?.ingestionInfo
  if (!info?.ingestionAddress || !info.streamName) return null
  return `${info.ingestionAddress.replace(/\/+$/, '')}/${info.streamName}`
}
