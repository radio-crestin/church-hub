import { useQuery } from '@tanstack/react-query'

import { mixingStatusQuery } from './useMixingStatus'
import { mixStateQuery } from '../service/mixStateQuery'
import { withPendingMixValues } from '../utils/pendingMixValues'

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
