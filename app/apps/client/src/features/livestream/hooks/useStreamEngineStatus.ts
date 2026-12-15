import { queryOptions, useQuery } from '@tanstack/react-query'

import { hasChurchPc } from '~/features/app-runtime'
import { STREAM_SOURCE_KEY } from './useStreamSourceConfig'
import { getStreamEngineStatus } from '../service'

export const streamEngineStatusQuery = () =>
  queryOptions({
    queryKey: [...STREAM_SOURCE_KEY, 'status'],
    queryFn: getStreamEngineStatus,
  })

/** The relay or camera stream now (checked every 3 s while live). */
export function useStreamEngineStatus() {
  const query = useQuery({
    ...streamEngineStatusQuery(),
    enabled: hasChurchPc(),
    refetchInterval: (current) => (current.state.data?.running ? 3000 : 15000),
  })
  return query.data
}
