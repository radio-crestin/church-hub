import { usePermissions } from '~/provider/permissions-provider'
import { AgentPane } from './AgentPane'
import { WaitingProposals } from './WaitingProposals'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { TerminalsView } from '../../terminals/components/TerminalsView'
import { TERMINAL_VIEW_PERMISSIONS } from '../../terminals/constants'

/**
 * The agent beside the faders: the conversation Agents shows large, so one
 * sees what it moves, with what waits for an OK over it. Who may not see the
 * conversations has what agents proposed and changed, and the guides.
 */
export function AgentConversationPane() {
  const { hasAnyPermission } = usePermissions()
  const { toggle } = useMixingPanes()
  if (!hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)) return <AgentPane />
  return (
    <>
      <WaitingProposals />
      <TerminalsView isInPane onOpenChanges={() => toggle('changes', true)} />
    </>
  )
}
