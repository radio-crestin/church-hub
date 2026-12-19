import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { hostFxKey } from '../constants'
import type { HostFxRouting } from '../types'

/** The slots saved for the console and whether it still has each one's routing; read again on a `hostfx` or `changes` ping. */
export function useHostFxRouting(enabled: boolean) {
  return useQuery({
    queryKey: hostFxKey('routing'),
    queryFn: () => callMixingTool<HostFxRouting>('host_fx_routing_status'),
    enabled,
  })
}
