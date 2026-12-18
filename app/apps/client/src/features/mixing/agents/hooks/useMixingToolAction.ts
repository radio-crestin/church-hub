import { useMutation, useQueryClient } from '@tanstack/react-query'

import { type AgentArea, agentQueryKey } from '../constants'
import { callMixingTool } from '../service/callMixingTool'

/**
 * A write tool as a mutation; its area is read again when it is done.
 * `timeoutMs`: for a tool that waits on purpose, longer than the usual 15 s.
 */
export function useMixingToolAction<I extends object, T = unknown>(
  area: AgentArea,
  name: string,
  timeoutMs?: number,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: I) => callMixingTool<T>(name, input, timeoutMs),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentQueryKey(area) }),
  })
}
