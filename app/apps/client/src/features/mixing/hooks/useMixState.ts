import { queryOptions, useQuery } from '@tanstack/react-query'

import { mixingStatusQuery } from './useMixingStatus'
import { MIX_STATE_QUERY_KEY } from '../constants'
import { fetchMixState } from '../service/fetchMixState'
import type { MixingStatus } from '../types'
import { withPendingMixValues } from '../utils/pendingMixValues'

/** Each console's strips on their own: one's are never shown while another is read. */
export const mixStateQuery = (console?: MixingStatus['console']) =>
  queryOptions({
    queryKey: [
      ...MIX_STATE_QUERY_KEY,
      console ? `${console.kind}:${console.host}:${console.port}` : null,
    ],
    queryFn: fetchMixState,
  })

/** The console's strips while it is connected (the server refuses otherwise), with the values still being sent on top. */
export function useMixState(isConnected: boolean) {
  const status = useQuery({ ...mixingStatusQuery(), enabled: isConnected })
  return useQuery({
    ...mixStateQuery(status.data?.console),
    select: withPendingMixValues,
    enabled: isConnected,
    retry: false,
  })
}
