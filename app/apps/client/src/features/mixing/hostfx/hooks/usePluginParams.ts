import { useQuery } from '@tanstack/react-query'

import { readMixingTool } from '../../agents/service/readMixingTool'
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
      readMixingTool<{ params: PluginParam[] }>('host_fx_params', {
        slotId,
        effectId,
        ...(filter && { filter }),
      }),
    enabled,
  })
}
