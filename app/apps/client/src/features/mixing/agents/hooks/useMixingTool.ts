import { useQuery } from '@tanstack/react-query'

import { type AgentArea, agentQueryKey } from '../constants'
import { callMixingTool } from '../service/callMixingTool'

/** A read tool's result, kept fresh by the area's `mixing_changed` ping. */
export function useMixingTool<T>(
  area: AgentArea,
  name: string,
  input: object = {},
  enabled = true,
) {
  return useQuery({
    queryKey: agentQueryKey(area, name, input),
    queryFn: () => callMixingTool<T>(name, input),
    enabled,
  })
}
