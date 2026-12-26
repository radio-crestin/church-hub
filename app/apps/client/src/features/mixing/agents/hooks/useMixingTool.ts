import { useQuery, useQueryClient } from '@tanstack/react-query'

import { MixingRequestError } from '../../service/MixingRequestError'
import { type AgentArea, agentQueryKey } from '../constants'
import { callMixingTool } from '../service/callMixingTool'
import { countHeldRead } from '../utils/heldReads'

/**
 * A read tool's result, kept fresh by the area's `mixing_changed` ping.
 * While a write this screen already shows in it is on its way (a
 * useMixingToolAction that `holds` this read), it keeps what it shows,
 * whatever asked to read it again (a ping, the library loaded): the last
 * such write's settling reads it then. A read the server calls wrong (400: a
 * file that isn't the right one) fails at once: asking again changes nothing.
 */
export function useMixingTool<T>(
  area: AgentArea,
  name: string,
  input: object = {},
  enabled = true,
) {
  const queryClient = useQueryClient()
  const queryKey = agentQueryKey(area, name, input)
  return useQuery({
    queryKey,
    queryFn: () => {
      const shown = queryClient.getQueryData<T>(queryKey)
      return shown !== undefined && countHeldRead(queryClient, queryKey, 0) > 0
        ? shown
        : callMixingTool<T>(name, input)
    },
    enabled,
    retry: (count, error) =>
      count < 3 &&
      !(error instanceof MixingRequestError && error.status === 400),
  })
}
