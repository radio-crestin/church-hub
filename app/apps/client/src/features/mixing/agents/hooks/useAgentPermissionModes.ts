import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { mixingRequest } from '../../service/mixingRequest'
import { AGENT_PERMISSIONS_QUERY_KEY } from '../constants'
import type { AgentPermissionModes } from '../permissionModes'

type ModeChange = Partial<Pick<AgentPermissionModes, 'claudeCode' | 'codex'>>

/** The agents' permission modes, and changing one (an administrator only). */
export function useAgentPermissionModes() {
  const queryClient = useQueryClient()
  const modes = useQuery({
    queryKey: AGENT_PERMISSIONS_QUERY_KEY,
    queryFn: () => mixingRequest<AgentPermissionModes>('agents/permissions'),
  })
  const change = useMutation({
    mutationFn: (next: ModeChange) =>
      mixingRequest<AgentPermissionModes>('agents/permissions', next, 'PUT'),
    onSuccess: (data) =>
      queryClient.setQueryData(AGENT_PERMISSIONS_QUERY_KEY, data),
  })
  return { modes, change }
}
