import { useMutation, useQueryClient } from '@tanstack/react-query'

import { type AgentArea, agentQueryKey } from '../constants'
import { callMixingTool } from '../service/callMixingTool'
import { countAreaWrite } from '../utils/areaWrites'

/**
 * A write tool as a mutation; its area is read again once the last of its
 * writes is done. Until then the area's reads keep what the screen shows
 * (useMixingTool): one started after an earlier write while a later one is
 * still on its way would bring back the values before the later one.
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
    onMutate: () => {
      countAreaWrite(queryClient, area, 1)
    },
    onSettled: () =>
      countAreaWrite(queryClient, area, -1) === 0
        ? queryClient.invalidateQueries({ queryKey: agentQueryKey(area) })
        : undefined,
  })
}
