import {
  queryOptions,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useMemo } from 'react'

import { useSocketConnected } from '~/features/presentation/socket/socketStore'
import { useHasPermission } from '~/provider/permissions-provider'
import { createLogger } from '~/utils/logger'
import { useLivestreamSocketState } from './useLivestreamSocketState'
import { getActiveBroadcast, startStream, stopStream } from '../service'
import { updateLivestreamSocketState } from '../socket/livestreamSocketState'
import type { BroadcastInfo, YouTubeVideoStatus } from '../types'
import { canReadStreamSetup } from '../utils/canReadStreamSetup'
import { youTubeVideoUrl } from '../utils/youTubeVideoUrl'

const logger = createLogger('app:livestream')

/** A start or a stop under way, whichever of the page's parts asked for it. */
const START_KEY = ['livestream', 'start']
const STOP_KEY = ['livestream', 'stop']

export const activeBroadcastQuery = () =>
  queryOptions({
    queryKey: ['livestream', 'broadcast', 'active'],
    queryFn: async () => {
      logger.debug('Fetching active broadcast')
      const broadcast = await getActiveBroadcast()
      logger.debug(
        `Active broadcast: ${broadcast ? `${broadcast.broadcastId} (${broadcast.status})` : 'none'}`,
      )
      return broadcast
    },
    staleTime: 10 * 1000,
  })

export function useStreaming() {
  const canViewSettings = useHasPermission('settings.view')
  const queryClient = useQueryClient()
  const { streamStartProgress, livestreamStatus, youtubeVideoStatus } =
    useLivestreamSocketState()
  const socketConnected = useSocketConnected()

  const broadcastQuery = useQuery({
    ...activeBroadcastQuery(),
    // The server pushes the stream it runs (livestream_status) and how its
    // video does (youtube_video_status): the broadcast is read again only
    // while one it doesn't run is on, or while those can't arrive.
    refetchInterval: (query) => {
      if (!socketConnected) return 30 * 1000
      return query.state.data && !livestreamStatus?.isLive ? 30 * 1000 : false
    },
    enabled: canReadStreamSetup(canViewSettings),
  })

  const startMutation = useMutation({
    mutationKey: START_KEY,
    mutationFn: async () => {
      logger.info('Starting stream')
      const result = await startStream()
      logger.info('Stream started', result?.broadcast?.broadcastId)
      return result
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['livestream', 'obs'] })
    },
  })

  const stopMutation = useMutation({
    mutationKey: STOP_KEY,
    mutationFn: async () => {
      logger.info('Stopping stream')
      const result = await stopStream()
      logger.info('Stream stopped')
      return result
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['livestream'] })
    },
  })

  const isStarting = useIsMutating({ mutationKey: START_KEY }) > 0
  const isStopping = useIsMutating({ mutationKey: STOP_KEY }) > 0

  // Use WebSocket livestream status if available, otherwise fall back to query
  const isLive =
    livestreamStatus !== null
      ? livestreamStatus.isLive
      : broadcastQuery.data?.status === 'live'

  // The broadcast info to display. Prefer the websocket livestreamStatus
  // (sent directly by the server with the correct broadcast data) over the
  // YouTube API query which can return stale/wrong broadcasts.
  const activeBroadcast = useMemo((): BroadcastInfo | null | undefined => {
    if (livestreamStatus?.isLive) {
      // On the web only: a broadcast YouTube has is not this stream's.
      if (!livestreamStatus.broadcastId) return null
      return {
        broadcastId: livestreamStatus.broadcastId,
        title: livestreamStatus.title || '',
        url:
          livestreamStatus.broadcastUrl ||
          youTubeVideoUrl(livestreamStatus.broadcastId),
        status: 'live',
        scheduledStartTime: new Date(
          livestreamStatus.startedAt || Date.now(),
        ).toISOString(),
        actualStartTime: new Date(
          livestreamStatus.startedAt || Date.now(),
        ).toISOString(),
      }
    }
    return broadcastQuery.data
  }, [livestreamStatus, broadcastQuery.data])

  // Another stream's status says nothing of this one. Without one, a stream
  // Church Hub runs waits for YouTube's word; one it doesn't run is live
  // because YouTube's own list says so.
  const videoStatus = ((): YouTubeVideoStatus | null => {
    if (!isLive || !activeBroadcast) return null
    const { broadcastId } = activeBroadcast
    if (youtubeVideoStatus?.broadcastId === broadcastId)
      return youtubeVideoStatus
    return livestreamStatus?.isLive
      ? { broadcastId, state: 'waiting', watchable: false }
      : { broadcastId, state: 'live', watchable: true }
  })()

  return {
    activeBroadcast,
    /** How the video does on YouTube; null: no stream there. */
    videoStatus,
    isLoadingBroadcast: broadcastQuery.isLoading,
    isLive,
    start: startMutation.mutate,
    startAsync: startMutation.mutateAsync,
    isStarting,
    stop: stopMutation.mutate,
    stopAsync: stopMutation.mutateAsync,
    isStopping,
    lastStartedBroadcast: startMutation.data?.broadcast,
    streamStartProgress,
    clearStreamStartProgress,
  }
}

function clearStreamStartProgress() {
  updateLivestreamSocketState({ streamStartProgress: null })
}
