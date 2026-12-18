import { useMutation, useQueryClient } from '@tanstack/react-query'

import { agentQueryKey } from '../../agents/constants'
import { callMixingTool } from '../../agents/service/callMixingTool'

/** Calls one camera sync tool (start, apply, undo, a profile), then reads OBS again. */
export function useObsSyncAction<T = unknown>(name: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: object = {}) => callMixingTool<T>(name, input),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentQueryKey('obs_sync') }),
  })
}
