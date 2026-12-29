import { useQuery } from '@tanstack/react-query'

import { readMixingTool } from '../../agents/service/readMixingTool'
import { hostFxKey } from '../constants'
import type { HostFxSettings } from '../types'

/** Host FX's settings on this computer: its audio interface, whether installed plug-ins may run, and whether this person may allow them. */
export function useHostFxSettings() {
  return useQuery({
    queryKey: hostFxKey('settings'),
    queryFn: () => readMixingTool<HostFxSettings>('host_fx_settings'),
  })
}
