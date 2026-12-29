import { useQuery } from '@tanstack/react-query'

import { readMixingTool } from '../../agents/service/readMixingTool'
import { hostFxKey } from '../constants'
import type { HostFxLive } from '../types'

/** The engine and what each slot runs, read again on a `hostfx` ping; reading never starts the engine. */
export function useHostFxLive(enabled: boolean) {
  return useQuery({
    queryKey: hostFxKey('live'),
    queryFn: () => readMixingTool<HostFxLive>('host_fx_slots'),
    enabled,
  })
}
