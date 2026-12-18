import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { hostFxKey } from '../constants'

/** Whether installed plug-ins may run on this computer, and whether this person may allow them (an administrator). */
export function useHostFxSettings() {
  return useQuery({
    queryKey: hostFxKey('settings'),
    queryFn: () =>
      callMixingTool<{ pluginsAllowed: boolean; canAllow: boolean }>(
        'host_fx_settings',
      ),
  })
}
