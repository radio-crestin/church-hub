import { useQuery } from '@tanstack/react-query'

import { useStreaming } from '../../hooks'
import { youTubeAuthQuery } from '../../hooks/useYouTubeAuth'
import type { YouTubeVideoState } from '../../types'
import { youTubeVideoUrl } from '../../utils/youTubeVideoUrl'

/** What the section says: YouTube's word on the video, or why there is none. */
export type YouTubeSectionState =
  | YouTubeVideoState
  | 'loading'
  | 'idle'
  | 'stopping'
  | 'not-connected'
  | 'web-only'

interface YouTubeSectionInfo {
  state: YouTubeSectionState
  video: { id: string; url: string; isReady: boolean } | null
}

/** The livestream on YouTube now, from the press on Start to its stop. */
export function useYouTubeSection(): YouTubeSectionInfo {
  const { data: auth } = useQuery(youTubeAuthQuery())
  const {
    activeBroadcast,
    videoStatus,
    isLive,
    isLoadingBroadcast,
    isStarting,
    isStopping,
    streamStartProgress,
  } = useStreaming()
  const none = (state: YouTubeSectionState) => ({ state, video: null })

  if (isStopping) return none('stopping')
  if (activeBroadcast && videoStatus) {
    const { broadcastId: id, url } = activeBroadcast
    return {
      state: videoStatus.state,
      video: { id, url, isReady: videoStatus.watchable },
    }
  }
  if (isLive) return none('web-only')
  if (auth && !auth.isAuthenticated) return none('not-connected')

  const step = streamStartProgress?.step
  if (isStarting || (step && step !== 'completed' && step !== 'error')) {
    const id = streamStartProgress?.broadcastId
    if (!id) return none('waiting')
    return {
      state: 'waiting',
      video: { id, url: youTubeVideoUrl(id), isReady: false },
    }
  }
  return none(isLoadingBroadcast ? 'loading' : 'idle')
}
