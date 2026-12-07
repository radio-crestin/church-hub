import { useQuery } from '@tanstack/react-query'

import { fetchThisCloudDevice } from '../service/cloudDetailsApi'

/** This app's own device on Church Hub Cloud, while it is connected. */
export function useThisCloudDevice(enabled: boolean) {
  return useQuery({
    queryKey: ['sync', 'cloud', 'this-device'],
    queryFn: fetchThisCloudDevice,
    enabled,
    retry: false,
    staleTime: 60_000,
  })
}
