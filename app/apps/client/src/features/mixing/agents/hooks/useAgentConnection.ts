import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { mixingRequest } from '../../service/mixingRequest'
import { AGENT_CONNECTION_QUERY_KEY } from '../constants'
import type { AgentConnection } from '../types'

/** How agents connect, and a way to replace the agent token. */
export function useAgentConnection(enabled: boolean) {
  const queryClient = useQueryClient()
  const connection = useQuery({
    queryKey: AGENT_CONNECTION_QUERY_KEY,
    queryFn: () => mixingRequest<AgentConnection>('agents/connection'),
    enabled,
  })
  const rotate = useMutation({
    mutationFn: () => mixingRequest<AgentConnection>('agents/token', {}),
    onSuccess: (data) =>
      queryClient.setQueryData(AGENT_CONNECTION_QUERY_KEY, data),
  })
  return { connection, rotate }
}
