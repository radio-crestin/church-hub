import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { hostFxKey } from '../constants'
import type { EffectsCatalog } from '../types'

/** The built-in effects and this computer's installed plug-ins found by the last scan (listing never scans). */
export function useHostFxEffects() {
  return useQuery({
    queryKey: hostFxKey('effects'),
    queryFn: () => callMixingTool<EffectsCatalog>('host_fx_effects'),
  })
}
