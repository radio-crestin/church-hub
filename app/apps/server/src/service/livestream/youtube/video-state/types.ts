/**
 * How a livestream's video does on YouTube, by YouTube's own word:
 * - `waiting`: the video exists, viewers can't watch it yet;
 * - `needs-go-live`: the video arrives, and YouTube waits for "Go live" in
 *   its Studio (the broadcast doesn't start by itself);
 * - `live`: viewers see it, and the video arrives;
 * - `no-signal`: it is live, but no video arrives;
 * - `ended`: YouTube ended it, while Church Hub still streams;
 * - `unknown`: YouTube doesn't answer.
 */
export type YouTubeVideoState =
  | 'waiting'
  | 'needs-go-live'
  | 'live'
  | 'no-signal'
  | 'ended'
  | 'unknown'

/** The running livestream's video on YouTube. */
export interface YouTubeVideoStatus {
  broadcastId: string
  state: YouTubeVideoState
  /** Viewers can watch it, or could: its link is ready, whatever came since. */
  watchable: boolean
}
