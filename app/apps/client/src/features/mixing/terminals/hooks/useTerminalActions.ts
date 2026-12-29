import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { ThinkingLevel } from '../../agents/thinkingLevels'
import { mixingRequest } from '../../service/mixingRequest'
import {
  LAST_MODE_KEY,
  START_TERMINAL_KEY,
  TERMINALS_QUERY_KEY,
} from '../constants'
import type { SessionMode } from '../conversation/types'
import type { TerminalAgent, TerminalInfo } from '../types'

export interface StartTerminal {
  agent: TerminalAgent
  mode: SessionMode
  cols: number
  rows: number
  /** A conversation's first message (Start on a playbook; a Mix review's request). */
  prompt?: string
  /** Runs the mix-review playbook, with `prompt` as what to review. */
  mixReview?: boolean
  /** Proposals-only: the person approves each change, so the agent proposes and can't write to any mixer. */
  review?: boolean
  /** Only when none is open; else the newest one is the answer. */
  onlyIfNone?: boolean
}

/** Start, restart and close terminals, switch an agent's view, change how much it thinks, and allow other devices; the list is read again after each. */
export function useTerminalActions() {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: TERMINALS_QUERY_KEY })
  const start = useMutation({
    mutationKey: START_TERMINAL_KEY,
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
  const switchMode = useMutation({
    mutationFn: ({ id, mode }: { id: string; mode: SessionMode }) =>
      mixingRequest<TerminalInfo>(`terminals/${id}/mode`, { mode }),
    onSuccess: (_, { mode }) => localStorage.setItem(LAST_MODE_KEY, mode),
    onSettled: refresh,
  })
  const setThinking = useMutation({
    mutationFn: ({ id, level }: { id: string; level: ThinkingLevel }) =>
      mixingRequest<TerminalInfo>(`terminals/${id}/thinking`, { level }),
    onSettled: refresh,
  })
  const otherDevices = useMutation({
    mutationFn: (on: boolean) =>
      mixingRequest('terminals/settings', { otherDevices: on }, 'PUT'),
    onSettled: refresh,
  })
  return { start, restart, close, switchMode, setThinking, otherDevices }
}
