import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { STREAM_SOURCE_KEY } from './useStreamSourceConfig'
import {
  getObsRelaySetup,
  pointObsToChurchHub,
  restoreObsStreamService,
} from '../service'

const OBS_KEY = [...STREAM_SOURCE_KEY, 'obs'] as const

/** Where OBS streams to, and the two changes Church Hub makes there. */
export function useObsRelaySetup(enabled: boolean) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: OBS_KEY,
    queryFn: getObsRelaySetup,
    enabled,
  })
  const onSuccess = (setup: Awaited<ReturnType<typeof getObsRelaySetup>>) =>
    queryClient.setQueryData(OBS_KEY, setup)
  const pointToChurchHub = useMutation({
    mutationFn: pointObsToChurchHub,
    onSuccess,
  })
  const restore = useMutation({
    mutationFn: restoreObsStreamService,
    onSuccess,
  })

  return {
    setup: query.data,
    error: query.error ?? pointToChurchHub.error ?? restore.error,
    pointToChurchHub: pointToChurchHub.mutate,
    restore: restore.mutate,
    isChanging: pointToChurchHub.isPending || restore.isPending,
  }
}
