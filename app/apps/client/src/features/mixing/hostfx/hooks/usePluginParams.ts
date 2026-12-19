import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { hostFxKey } from '../constants'
import type { PluginParam } from '../types'

/** A running plug-in's parameters whose name has `filter` in it, read again after each change. */
export function usePluginParams(
  slotId: string,
  effectId: string,
  filter: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: hostFxKey('params', slotId, effectId, filter),
    queryFn: () =>
      callMixingTool<{ params: PluginParam[] }>('host_fx_params', {
        slotId,
        effectId,
        ...(filter && { filter }),
      }),
    enabled,
  })
}
