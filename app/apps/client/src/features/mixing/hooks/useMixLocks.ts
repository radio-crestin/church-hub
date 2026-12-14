import { useQuery } from '@tanstack/react-query'

import { MIX_LOCKS_QUERY_KEY } from '../constants'
import { fetchMixLocks } from '../service/fetchMixLocks'

/** The parameters the operator holds, kept fresh by the `mixing_changed` ping. */
export function useMixLocks(enabled: boolean) {
  return useQuery({
    queryKey: MIX_LOCKS_QUERY_KEY,
    queryFn: fetchMixLocks,
    enabled,
  })
}
