import { useMutation, useQueryClient } from '@tanstack/react-query'

import { type AgentArea, agentQueryKey, agentWriteKey } from '../constants'
import { callMixingTool } from '../service/callMixingTool'

/**
 * A write tool as a mutation; its area is read again when the last of its
 * writes is done. Reading it after an earlier write while a later one is
 * still on its way would bring back the values before the later one, over
 * what the screen already shows (TanStack Query's concurrent optimistic
 * updates).
 */
export function useMixingToolAction<I extends object, T = unknown>(
  area: AgentArea,
  name: string,
) {
  const queryClient = useQueryClient()
  const mutationKey = agentWriteKey(area)
  return useMutation({
    mutationKey,
    mutationFn: (input: I) => callMixingTool<T>(name, input),
    onSettled: () =>
      queryClient.isMutating({ mutationKey }) === 1
        ? queryClient.invalidateQueries({ queryKey: agentQueryKey(area) })
        : undefined,
  })
}
