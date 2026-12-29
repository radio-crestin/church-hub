import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { mixingRequest } from '../../service/mixingRequest'
import { AGENT_THINKING_QUERY_KEY } from '../constants'
import type {
  AgentThinking,
  ThinkingAgent,
  ThinkingLevel,
} from '../thinkingLevels'

/** How much a new agent thinks, and changing it. */
export function useAgentThinking() {
  const queryClient = useQueryClient()
  const levels = useQuery({
    queryKey: AGENT_THINKING_QUERY_KEY,
    queryFn: () => mixingRequest<AgentThinking>('agents/thinking'),
  })
  const change = useMutation({
    mutationFn: (next: Partial<Record<ThinkingAgent, ThinkingLevel>>) =>
      mixingRequest<AgentThinking>('agents/thinking', next, 'PUT'),
    onSuccess: (data) =>
      queryClient.setQueryData(AGENT_THINKING_QUERY_KEY, data),
  })
  return { levels, change }
}
