import { useTranslation } from 'react-i18next'

import { ChangeLog } from './ChangeLog'
import { useMixSelection } from '../../hooks/useMixSelection'
import type { ChangeScope, ShownAgent } from '../../hooks/useShownAgent'

interface AgentChangesProps {
  agent: ShownAgent
  scope: Exclude<ChangeScope, 'everyone'>
}

/** What the shown agent changed on the mixer, in this session or in all of its own (the log outlives them, and the app closing); when nothing, it says so. */
export function AgentChanges({ agent, scope }: AgentChangesProps) {
  const { t } = useTranslation('mixing')
  const { select } = useMixSelection()
  return (
    <ChangeLog
      filter={
        scope === 'session'
          ? { session: agent.sessionId }
          : { agent: agent.loggedAs }
      }
      onSelectStrip={select}
      empty={t(`changes.scope.empty.${scope}`, { agent: agent.label })}
      testId="mixing-changes"
    />
  )
}
