import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { hostFxKey } from '../constants'
import type { HostFxPlan, HostFxRequest } from '../types'

type UsbPick = { usbSend?: number; usbReturn?: number }

/**
 * A slot's routing planned on the console as it is now (nothing is
 * written), with the USB send or pair the person picked when none was free.
 * `request` is what applying it sends.
 */
export function useHostFxPlan(
  base: HostFxRequest,
  slotId: string,
  enabled: boolean,
) {
  const [choice, choose] = useState<UsbPick>({})
  const request = { ...base, ...choice }
  const query = useQuery({
    queryKey: hostFxKey('plan', slotId, request),
    queryFn: () =>
      callMixingTool<HostFxPlan>('host_fx_routing_plan', {
        ...request,
        slotId,
      }),
    enabled,
    staleTime: 0,
    gcTime: 0,
  })
  return { ...query, request, choice, choose }
}
