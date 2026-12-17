import { useQuery } from '@tanstack/react-query'

import { MIX_STATE_QUERY_KEY } from '../constants'
import { fetchMixState } from '../service/fetchMixState'
import { withPendingMixValues } from '../utils/pendingMixValues'

/** The console's strips while it is connected (the server refuses otherwise), with the values still being sent on top. */
export function useMixState(isConnected: boolean) {
  return useQuery({
    queryKey: MIX_STATE_QUERY_KEY,
    queryFn: fetchMixState,
    select: withPendingMixValues,
    enabled: isConnected,
    retry: false,
  })
}
