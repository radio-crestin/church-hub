import {
  queryOptions,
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
import type { BroadcastInfo } from '../types'
import { canReadStreamSetup } from '../utils/canReadStreamSetup'

const logger = createLogger('app:livestream')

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
  const { streamStartProgress, livestreamStatus } = useLivestreamSocketState()
  const socketConnected = useSocketConnected()

  const broadcastQuery = useQuery({
    ...activeBroadcastQuery(),
    // The server pushes the stream it runs (livestream_status): the broadcast
    // is read again while one is on, or while that push can't arrive.
    refetchInterval: (query) =>
      query.state.data || !socketConnected ? 30 * 1000 : false,
    enabled: canReadStreamSetup(canViewSettings),
  })

  const startMutation = useMutation({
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

  // Use WebSocket livestream status if available, otherwise fall back to query
  const isLive =
    livestreamStatus !== null
      ? livestreamStatus.isLive
      : broadcastQuery.data?.status === 'live'

  // The broadcast info to display. Prefer the websocket livestreamStatus
  // (sent directly by the server with the correct broadcast data) over the
  // YouTube API query which can return stale/wrong broadcasts.
  const activeBroadcast = useMemo((): BroadcastInfo | null | undefined => {
    if (livestreamStatus?.isLive && livestreamStatus.broadcastId) {
      return {
        broadcastId: livestreamStatus.broadcastId,
        title: livestreamStatus.title || '',
        url:
          livestreamStatus.broadcastUrl ||
          `https://youtu.be/${livestreamStatus.broadcastId}`,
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

  return {
    activeBroadcast,
    isLoadingBroadcast: broadcastQuery.isLoading,
    isLive,
    start: startMutation.mutate,
    startAsync: startMutation.mutateAsync,
    isStarting: startMutation.isPending,
    stop: stopMutation.mutate,
    stopAsync: stopMutation.mutateAsync,
    isStopping: stopMutation.isPending,
    lastStartedBroadcast: startMutation.data?.broadcast,
    streamStartProgress,
    clearStreamStartProgress,
  }
}

function clearStreamStartProgress() {
  updateLivestreamSocketState({ streamStartProgress: null })
}
