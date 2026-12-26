import { useEffect, useState } from 'react'

import { followVideo } from '../service/followVideo'
import type { PublicVideo } from '../types'

export type FollowedVideo =
  | { state: 'loading' | 'offline' | 'gone'; video: null }
  | { state: 'found'; video: PublicVideo }

/** A video as the hub has it, kept up to date by its pushes. */
export function useFollowedVideo(service: string, id: string): FollowedVideo {
  const [followed, setFollowed] = useState<FollowedVideo>({
    state: 'loading',
    video: null,
  })
  useEffect(
    () =>
      followVideo(service, id, {
        onVideo: (video) => setFollowed({ state: 'found', video }),
        onGone: () => setFollowed({ state: 'gone', video: null }),
        // What already shows goes on: the video plays from elsewhere.
        onOffline: () =>
          setFollowed((now) =>
            now.video ? now : { state: 'offline', video: null },
          ),
      }),
    [service, id],
  )
  return followed
}
