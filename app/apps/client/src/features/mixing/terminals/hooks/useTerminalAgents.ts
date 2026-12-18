import { useQuery } from '@tanstack/react-query'

import { mixingRequest } from '../../service/mixingRequest'
import { TERMINAL_AGENTS_QUERY_KEY } from '../constants'
import type { AgentAvailability } from '../types'

/** Which agents this computer can run, for the new-session picker. */
export function useTerminalAgents(enabled: boolean) {
  return useQuery({
    queryKey: TERMINAL_AGENTS_QUERY_KEY,
    queryFn: () => mixingRequest<AgentAvailability[]>('terminals/agents'),
    enabled,
    staleTime: 60_000,
  })
}
