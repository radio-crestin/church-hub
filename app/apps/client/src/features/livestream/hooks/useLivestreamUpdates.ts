import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

import type { LivestreamStatus, StreamStartProgress } from '../types'
import {
  LIVESTREAM_STATUS_KEY,
  STREAM_START_PROGRESS_KEY,
} from '../utils/applyLivestreamMessage'

/**
 * The stream's status and start progress as the server pushes them
 * (applyLivestreamMessage keeps them in the query cache): read here, never
 * fetched.
 */
export function useLivestreamUpdates() {
  const queryClient = useQueryClient()
  const livestreamStatus =
    useQuery<LivestreamStatus | null>({
      queryKey: LIVESTREAM_STATUS_KEY,
      queryFn: skipToken,
    }).data ?? null
  const streamStartProgress =
    useQuery<StreamStartProgress | null>({
      queryKey: STREAM_START_PROGRESS_KEY,
      queryFn: skipToken,
    }).data ?? null
  const clearStreamStartProgress = useCallback(() => {
    queryClient.setQueryData(STREAM_START_PROGRESS_KEY, null)
  }, [queryClient])

  return { livestreamStatus, streamStartProgress, clearStreamStartProgress }
}
