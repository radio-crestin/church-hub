import type { YouTubeVideoState } from './types'

/** The parts of YouTube's liveBroadcast that say how its video does. */
export interface LiveBroadcast {
  status?: { lifeCycleStatus?: string }
  contentDetails?: { boundStreamId?: string; enableAutoStart?: boolean }
}

/**
 * The video's state from its broadcast and `streamStatus`, its bound
 * stream's ("active" while video arrives; undefined: no stream is bound).
 */
export function videoStateOf(
  { status, contentDetails }: LiveBroadcast,
  streamStatus: string | undefined,
): YouTubeVideoState {
  switch (status?.lifeCycleStatus) {
    case 'live':
      return !streamStatus || streamStatus === 'active' ? 'live' : 'no-signal'
    case 'complete':
    case 'revoked':
      return 'ended'
    default:
      return streamStatus === 'active' &&
        contentDetails?.enableAutoStart === false
        ? 'needs-go-live'
        : 'waiting'
  }
}
