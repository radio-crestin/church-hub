import { followEvents } from './followEvents'
import type { PublicVideo } from '../types'

interface FollowVideo {
  onVideo: (video: PublicVideo) => void
  onGone: () => void
  /** Neither its changes nor the video itself can be read now. */
  onOffline: () => void
}

/**
 * One video, and each change of it (it ends, it gets its picture), pushed
 * by the hub. While the hub can't push (too many pages watch already), the
 * video is read once per try, so it still plays.
 */
export function followVideo(
  service: string,
  id: string,
  { onVideo, onGone, onOffline }: FollowVideo,
): () => void {
  const url = `${service}/videos/${encodeURIComponent(id)}`
  let stopped = false

  const readOnce = async () => {
    try {
      const response = await fetch(url, { cache: 'no-store' })
      if (!response.ok) throw new Error(`The hub answered ${response.status}`)
      const video = (await response.json()) as PublicVideo
      if (!stopped) onVideo(video)
    } catch {
      if (!stopped) onOffline()
    }
  }

  const stop = followEvents({
    url: `${url}/events`,
    onEvent: (event, data) => {
      if (event === 'video') onVideo(data as PublicVideo)
    },
    onDown: () => void readOnce(),
    onGone,
  })
  return () => {
    stopped = true
    stop()
  }
}
