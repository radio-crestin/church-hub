import { youtubeApiFetch } from './client'
import { getYouTubeConfig } from './config'

interface LiveStreamsAnswer {
  items?: {
    cdn?: {
      ingestionInfo?: { rtmpsIngestionAddress?: string; streamName?: string }
    }
  }[]
}

/**
 * Where Church Hub's FFmpeg sends a broadcast's video: the RTMPS address of
 * the liveStream bound to it (its stream key), or the one the YouTube
 * settings bind, else null. RTMPS only: over plain RTMP the stream key
 * would cross the network readable. The URL carries the stream key: a
 * secret, never logged and never sent to a client.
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
  if (!info?.rtmpsIngestionAddress || !info.streamName) return null
  return `${info.rtmpsIngestionAddress.replace(/\/+$/, '')}/${info.streamName}`
}
