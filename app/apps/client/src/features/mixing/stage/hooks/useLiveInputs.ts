import { useQuery } from '@tanstack/react-query'

import { agentQueryKey } from '../../agents/constants'
import { callMixingTool } from '../../agents/service/callMixingTool'
import type { LiveInputs } from '../types'

/**
 * The console's input channels, read live once when the stage opens (and on
 * its Refresh): their names, sockets, gain and phantom. Never read again on
 * its own, so the console isn't asked while nobody looks.
 */
export function useLiveInputs() {
  return useQuery({
    queryKey: agentQueryKey('inputs', 'room_list_inputs'),
    queryFn: () => callMixingTool<LiveInputs>('room_list_inputs'),
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  })
}
