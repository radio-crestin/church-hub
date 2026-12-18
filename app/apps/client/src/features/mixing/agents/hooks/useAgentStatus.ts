import { useQuery } from '@tanstack/react-query'

import { mixingRequest } from '../../service/mixingRequest'
import { AGENT_STATUS_QUERY_KEY } from '../constants'
import type { AgentStatuses } from '../types'

/** Each agent's state, read when the page opens (and on focus): nothing polls it. */
export function useAgentStatus(enabled = true) {
  return useQuery({
    queryKey: AGENT_STATUS_QUERY_KEY,
    queryFn: () => mixingRequest<AgentStatuses>('agents/status'),
    enabled,
  })
}
