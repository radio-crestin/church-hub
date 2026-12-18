import { useMutation, useQueryClient } from '@tanstack/react-query'

import { mixingRequest } from '../../service/mixingRequest'
import { TERMINALS_QUERY_KEY } from '../constants'
import type { AgentPermissionMode, TerminalAgent, TerminalInfo } from '../types'

export interface StartTerminal {
  agent: TerminalAgent
  folder: string | null
  permissions: AgentPermissionMode
  cols: number
  rows: number
}

/** Start, restart and close terminals, and allow other devices; the list is read again after each. */
export function useTerminalActions() {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: TERMINALS_QUERY_KEY })
  const start = useMutation({
    mutationFn: (request: StartTerminal) =>
      mixingRequest<TerminalInfo>('terminals', request),
    onSettled: refresh,
  })
  const restart = useMutation({
    mutationFn: (id: string) =>
      mixingRequest<TerminalInfo>(`terminals/${id}/restart`, {}),
    onSettled: refresh,
  })
  const close = useMutation({
    mutationFn: (id: string) =>
      mixingRequest<null>(`terminals/${id}`, undefined, 'DELETE'),
    onSettled: refresh,
  })
  const otherDevices = useMutation({
    mutationFn: (on: boolean) =>
      mixingRequest('terminals/settings', { otherDevices: on }, 'PUT'),
    onSettled: refresh,
  })
  return { start, restart, close, otherDevices }
}
