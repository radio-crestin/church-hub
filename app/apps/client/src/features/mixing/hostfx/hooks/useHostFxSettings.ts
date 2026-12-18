import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { hostFxKey } from '../constants'
import type { HostFxSettings } from '../types'

/** Host FX's settings on this computer: its audio interface, whether installed plug-ins may run, and whether this person may allow them. */
export function useHostFxSettings() {
  return useQuery({
    queryKey: hostFxKey('settings'),
    queryFn: () => callMixingTool<HostFxSettings>('host_fx_settings'),
  })
}
