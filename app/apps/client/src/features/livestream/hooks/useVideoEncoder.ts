import { useQuery } from '@tanstack/react-query'

import { STREAM_SOURCE_KEY } from './useStreamSourceConfig'
import { getVideoEncoder } from '../service'

/** The encoder the camera source uses (tried once per server run). */
export function useVideoEncoder(enabled: boolean) {
  const query = useQuery({
    queryKey: [...STREAM_SOURCE_KEY, 'encoder'],
    queryFn: getVideoEncoder,
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
  })
  return { encoder: query.data, error: query.error }
}
