import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import { type AgentArea, agentQueryKey } from '../constants'
import { callMixingTool } from '../service/callMixingTool'
import { countHeldRead } from '../utils/heldReads'

interface MixingToolActionOptions {
  /** For a tool that waits on purpose, longer than the usual 15 s. */
  timeoutMs?: number
  /**
   * The read this write is already shown in, before the server answers (an
   * optimistic change): until the last such write settles, that read keeps
   * what it shows (useMixingTool), since one started after an earlier write
   * while a later one is still on its way would bring back the values
   * before the later one. Only for quick writes: a held read never updates.
   */
  holds?: QueryKey
}

/** A write tool as a mutation; its area is read again once it settles. */
export function useMixingToolAction<I extends object, T = unknown>(
  area: AgentArea,
  name: string,
  { timeoutMs, holds }: MixingToolActionOptions = {},
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: I) => callMixingTool<T>(name, input, timeoutMs),
    onMutate: () => {
      if (holds) countHeldRead(queryClient, holds, 1)
    },
    onSettled: () =>
      !holds || countHeldRead(queryClient, holds, -1) === 0
        ? queryClient.invalidateQueries({ queryKey: agentQueryKey(area) })
        : undefined,
  })
}
