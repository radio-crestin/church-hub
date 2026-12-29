import { useState } from 'react'

import { createLogger } from '~/utils/logger'
import { useTerminalActions } from './useTerminalActions'
import { DEFAULT_COLS, DEFAULT_ROWS, LAST_AGENT_KEY } from '../constants'
import type { TerminalAgent, TerminalInfo } from '../types'
import { lastMode } from '../utils/lastMode'

const logger = createLogger('mixing:terminals')

/** Starts a terminal of the kind asked for, shown as sessions were last shown here; null when it didn't start (`problem`). */
export function useNewTerminal() {
  const { start } = useTerminalActions()
  /** What the server said when it didn't start. */
  const [problem, setProblem] = useState<string | null>(null)

  const startNew = async (
    agent: TerminalAgent,
    { onlyIfNone = false } = {},
  ): Promise<TerminalInfo | null> => {
    setProblem(null)
    try {
      const terminal = await start.mutateAsync({
        agent,
        mode: agent === 'shell' ? 'terminal' : lastMode(),
        cols: DEFAULT_COLS,
        rows: DEFAULT_ROWS,
        onlyIfNone,
      })
      localStorage.setItem(LAST_AGENT_KEY, agent)
      return terminal
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      logger.warn('Starting a terminal failed', message)
      setProblem(message)
      return null
    }
  }

  return {
    startNew,
    starting: start.isPending,
    problem,
    dismiss: () => setProblem(null),
  }
}
