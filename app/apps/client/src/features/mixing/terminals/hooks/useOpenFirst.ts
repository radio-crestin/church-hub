import { useIsMutating } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { useOnPageReturn } from '~/hooks/useOnPageReturn'
import { useStartableAgents } from './useStartableAgents'
import { START_TERMINAL_KEY } from '../constants'
import type { TerminalAgent } from '../types'

/**
 * Opens a terminal by itself, for who may run them, when the Agents view
 * opens and none runs: the agent used last, else the one installed, else a
 * shell (`agentsOnly`: nothing). Once per visit, so closing the last one leaves none (coming back to
 * the page, kept while hidden, is a new visit); a start
 * already under way (the view left and opened again) is waited for.
 * Returns whether it is still finding out or starting.
 */
export function useOpenFirst(
  start: (agent: TerminalAgent) => void,
  agentsOnly: boolean,
): boolean {
  const { list, canRun, preferred, checked, unknown } = useStartableAgents()
  const settled = useRef(false)
  const [visit, setVisit] = useState(0)
  useOnPageReturn(() => {
    // What it knew is from before: another screen may have opened one since.
    settled.current = true
    void list.refetch().then(() => {
      settled.current = false
      setVisit((count) => count + 1)
    })
  })
  const starting =
    useIsMutating({ mutationKey: START_TERMINAL_KEY, status: 'pending' }) > 0
  const none =
    list.isSuccess && canRun && list.data.terminals.length === 0 && !starting
  const ready = none && !list.isFetching && (checked || unknown)
  const known = list.isSuccess && !list.isFetching && !none && !starting

  useEffect(() => {
    if (settled.current) return
    if (known) settled.current = true
    if (!ready) return
    settled.current = true
    if (preferred || !agentsOnly) start(preferred ?? 'shell')
  }, [visit, known, ready, preferred, agentsOnly, start])

  return starting || (none && !settled.current)
}
