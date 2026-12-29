import type { YouTubeVideoState } from './types'
import { type LiveBroadcast, videoStateOf } from './videoStateOf'
import { youtubeApiFetch } from '../client'

/** YouTube answers well within this. */
const ANSWER_TIMEOUT_MS = 10_000

/** Asks YouTube how a broadcast's video does. Throws when it doesn't say. */
export async function readVideoState(
  broadcastId: string,
): Promise<YouTubeVideoState> {
  const ask = <T>(resource: string, part: string, id: string) =>
    youtubeApiFetch<{ items?: T[] }>(
      resource,
      { part, id },
      { signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS) },
    )

  const { items: [broadcast] = [] } = await ask<LiveBroadcast>(
    'liveBroadcasts',
    'status,contentDetails',
    broadcastId,
  )
  if (!broadcast) throw new Error(`Broadcast ${broadcastId} not found`)

  const streamId = broadcast.contentDetails?.boundStreamId
  if (!streamId) return videoStateOf(broadcast, undefined)
  const { items: [stream] = [] } = await ask<{
    status?: { streamStatus?: string }
  }>('liveStreams', 'status', streamId)
  return videoStateOf(broadcast, stream?.status?.streamStatus)
}
