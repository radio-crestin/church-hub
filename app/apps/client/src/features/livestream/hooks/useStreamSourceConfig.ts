import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { hasChurchPc } from '~/features/app-runtime'
import {
  getStreamSourceConfig,
  renewIngestKey,
  updateStreamSourceConfig,
} from '../service'
import type { StreamSourceConfig, StreamSourceConfigUpdate } from '../types'

export const STREAM_SOURCE_KEY = ['livestream', 'source'] as const
const CONFIG_KEY = [...STREAM_SOURCE_KEY, 'config'] as const

export const streamSourceConfigQuery = () =>
  queryOptions({ queryKey: CONFIG_KEY, queryFn: getStreamSourceConfig })

/** The Stream source settings, saved one change at a time. */
export function useStreamSourceConfig() {
  const queryClient = useQueryClient()
  const query = useQuery({
    ...streamSourceConfigQuery(),
    // The stream is the church PC's.
    enabled: hasChurchPc(),
  })
  const saved = (config: StreamSourceConfig) => {
    queryClient.setQueryData(CONFIG_KEY, config)
    queryClient.invalidateQueries({ queryKey: STREAM_SOURCE_KEY })
  }
  const update = useMutation({
    mutationFn: (change: StreamSourceConfigUpdate) =>
      updateStreamSourceConfig(change),
    onSuccess: saved,
  })
  const renewKey = useMutation({ mutationFn: renewIngestKey, onSuccess: saved })

  return {
    config: query.data,
    isLoading: query.isLoading,
    loadError: query.error,
    update: update.mutate,
    updateAsync: update.mutateAsync,
    updateError: update.error,
    renewKey: renewKey.mutate,
    isRenewingKey: renewKey.isPending,
  }
}
