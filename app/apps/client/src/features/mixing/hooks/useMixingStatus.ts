import { useQuery } from '@tanstack/react-query'

import { MIXING_STATUS_QUERY_KEY } from '../constants'
import { fetchMixingStatus } from '../service/fetchMixingStatus'

/** The console's connection, kept fresh by the `mixing_changed` ping. */
export function useMixingStatus() {
  return useQuery({
    queryKey: MIXING_STATUS_QUERY_KEY,
    queryFn: fetchMixingStatus,
  })
}
