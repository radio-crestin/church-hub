import { useMutation, useQueryClient } from '@tanstack/react-query'

import { type AgentArea, agentQueryKey } from '../constants'
import { callMixingTool } from '../service/callMixingTool'

/** A write tool as a mutation; its area is read again when it is done. */
export function useMixingToolAction<I extends object, T = unknown>(
  area: AgentArea,
  name: string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: I) => callMixingTool<T>(name, input),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentQueryKey(area) }),
  })
}
