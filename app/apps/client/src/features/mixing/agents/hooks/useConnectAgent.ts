import { useMutation, useQueryClient } from '@tanstack/react-query'

import { mixingRequest } from '../../service/mixingRequest'
import { AGENT_STATUS_QUERY_KEY } from '../constants'
import type { CliAgent } from '../types'

/** Connect: Church Hub runs the agent's own `mcp add`, then its state is read again. */
export function useConnectAgent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (agent: CliAgent) =>
      mixingRequest<unknown>('agents/connect', { agent }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: AGENT_STATUS_QUERY_KEY }),
  })
}
