import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { hostFxKey } from '../constants'
import type { HostFxLive } from '../types'

/** The engine and what each slot runs, read again on a `hostfx` ping; reading never starts the engine. */
export function useHostFxLive(enabled: boolean) {
  return useQuery({
    queryKey: hostFxKey('live'),
    queryFn: () => callMixingTool<HostFxLive>('host_fx_slots'),
    enabled,
  })
}
