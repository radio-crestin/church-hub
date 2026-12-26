import { useState } from 'react'

import { createLogger } from '~/utils/logger'
import { useTerminalActions } from './useTerminalActions'
import { useTerminalAgents } from './useTerminalAgents'
import { DEFAULT_COLS, DEFAULT_ROWS, LAST_AGENT_KEY } from '../constants'
import type { TerminalAgent, TerminalInfo } from '../types'
import { lastAgent } from '../utils/lastAgent'

const logger = createLogger('mixing:terminals')

/** Why a terminal didn't start: its program isn't installed, or what the server said. */
export type NewTerminalProblem =
  | { missing: Exclude<TerminalAgent, 'shell'> }
  | { error: string }

/**
 * Starts a terminal at once: the kind asked for, else the one started last.
 * One that isn't installed is looked for again first, as it may have been
 * installed since.
 */
export function useNewTerminal(
  canRun: boolean,
  onStarted: (terminal: TerminalInfo) => void,
) {
  const agents = useTerminalAgents(canRun)
  const { start } = useTerminalActions()
  const [starting, setStarting] = useState(false)
  const [problem, setProblem] = useState<NewTerminalProblem | null>(null)

  const isMissing = (agent: TerminalAgent, list = agents.data) =>
    list?.find((entry) => entry.agent === agent)?.available === false

  const startNew = async (agent: TerminalAgent = lastAgent()) => {
    if (starting) return
    setStarting(true)
    setProblem(null)
    try {
      if (agent !== 'shell' && (!agents.data || isMissing(agent))) {
        const { data } = await agents.refetch()
        if (isMissing(agent, data)) {
          setProblem({ missing: agent })
          return
        }
      }
      const terminal = await start.mutateAsync({
        agent,
        mode: 'conversation',
        cols: DEFAULT_COLS,
        rows: DEFAULT_ROWS,
      })
      localStorage.setItem(LAST_AGENT_KEY, agent)
      onStarted(terminal)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      logger.warn('Starting a terminal failed', message)
      setProblem({ error: message })
    } finally {
      setStarting(false)
    }
  }

  return {
    startNew,
    starting,
    isMissing,
    problem,
    dismiss: () => setProblem(null),
  }
}
