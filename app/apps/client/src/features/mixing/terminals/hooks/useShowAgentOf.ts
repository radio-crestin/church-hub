import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useShownAgent } from '../../hooks/useShownAgent'
import { LOGGED_AS } from '../constants'
import type { TerminalInfo } from '../types'

/** Tells the Changes pane whose session is shown, so it can list what that agent changed; it stays told while the pane covers this view (a phone's tabs). */
export function useShowAgentOf(terminal: TerminalInfo | undefined): void {
  const { t } = useTranslation('mixing')
  const { setAgent } = useShownAgent()
  const sessionId = terminal?.id
  const agent = terminal?.agent
  const label = agent && t(`terminals.agents.${agent}`)
  useEffect(() => {
    setAgent(
      sessionId && label && agent && agent !== 'shell'
        ? { sessionId, label, loggedAs: LOGGED_AS[agent] }
        : null,
    )
  }, [sessionId, agent, label, setAgent])
}
