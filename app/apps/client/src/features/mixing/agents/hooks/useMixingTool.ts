import { useQuery, useQueryClient } from '@tanstack/react-query'

import { type AgentArea, agentQueryKey } from '../constants'
import { callMixingTool } from '../service/callMixingTool'
import { countAreaWrite } from '../utils/areaWrites'

/**
 * A read tool's result, kept fresh by the area's `mixing_changed` ping.
 * While this screen's writes to the area are on their way it keeps what it
 * shows, whatever asked to read it again (a ping, the library loaded): the
 * last write's settling reads it then.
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
      return shown !== undefined && countAreaWrite(queryClient, area, 0) > 0
        ? shown
        : callMixingTool<T>(name, input)
    },
    enabled,
  })
}
