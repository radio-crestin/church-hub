import { queryOptions, useQuery } from '@tanstack/react-query'

import { hasPcMedia } from '~/features/app-runtime'
import { STREAM_SOURCE_KEY } from './useStreamSourceConfig'
import { getStreamEngineStatus } from '../service'

export const streamEngineStatusQuery = () =>
  queryOptions({
    queryKey: [...STREAM_SOURCE_KEY, 'status'],
    queryFn: getStreamEngineStatus,
  })

/**
 * The relay or camera stream now, checked every 3 s while live, and with
 * OBS → Church Hub chosen: OBS may try to stream before the livestream runs.
 */
export function useStreamEngineStatus() {
  const query = useQuery({
    ...streamEngineStatusQuery(),
    enabled: hasPcMedia(),
    refetchInterval: ({ state: { data } }) =>
      data?.running || data?.configuredSource === 'obs-relay' ? 3000 : 15000,
  })
  return query.data
}
