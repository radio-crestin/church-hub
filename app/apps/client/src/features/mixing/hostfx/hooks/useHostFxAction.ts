import { useMutation, useQueryClient } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { HOSTFX_QUERY_KEY } from '../constants'

/** A Host FX tool that changes something, as a mutation: Host FX is read again when it is done. */
export function useHostFxAction<I extends object, T = unknown>(name: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: I) => callMixingTool<T>(name, input),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: HOSTFX_QUERY_KEY }),
  })
}
