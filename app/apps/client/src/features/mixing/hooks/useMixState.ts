import { queryOptions, useQuery } from '@tanstack/react-query'

import { MIX_STATE_QUERY_KEY } from '../constants'
import { fetchMixState } from '../service/fetchMixState'

export const mixStateQuery = () =>
  queryOptions({
    queryKey: MIX_STATE_QUERY_KEY,
    queryFn: fetchMixState,
    retry: false,
  })

/** The console's strips while it is connected (the server refuses otherwise). */
export function useMixState(isConnected: boolean) {
  return useQuery({ ...mixStateQuery(), enabled: isConnected })
}
