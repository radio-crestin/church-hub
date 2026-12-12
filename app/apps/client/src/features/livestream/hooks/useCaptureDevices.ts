import { useQuery } from '@tanstack/react-query'

import { STREAM_SOURCE_KEY } from './useStreamSourceConfig'
import { getCaptureDevices } from '../service'

/** The cameras and microphones of this computer (listed by FFmpeg). */
export function useCaptureDevices(enabled: boolean) {
  const query = useQuery({
    queryKey: [...STREAM_SOURCE_KEY, 'devices'],
    queryFn: getCaptureDevices,
    enabled,
    staleTime: 60 * 1000,
  })
  return {
    devices: query.data,
    isFetching: query.isFetching,
    error: query.error,
    refresh: query.refetch,
  }
}
