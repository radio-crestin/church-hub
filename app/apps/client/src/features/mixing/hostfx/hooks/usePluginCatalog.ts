import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { hostFxKey } from '../constants'
import type { PluginCatalog } from '../types'

/** Every plug-in found, the ones blocked and the folders searched: for an administrator managing them. */
export function usePluginCatalog(enabled: boolean) {
  return useQuery({
    queryKey: hostFxKey('plugins'),
    queryFn: () => callMixingTool<PluginCatalog>('host_fx_plugins'),
    enabled,
  })
}
