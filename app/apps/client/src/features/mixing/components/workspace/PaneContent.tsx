import { useTranslation } from 'react-i18next'

import { useIsWide } from './useIsWide'
import { usePaneTitle } from './usePaneTitle'
import { WorkspacePane } from './WorkspacePane'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { useMixSelection } from '../../hooks/useMixSelection'
import type { MixingPane, MixingView } from '../../types'
import { targetLabel } from '../../utils/targetLabel'
import { AgentConversationPane } from '../agent/AgentConversationPane'
import { AgentPane } from '../agent/AgentPane'
import { LargeAgentButton } from '../agent/LargeAgentButton'
import { ChangesPane } from '../changes/ChangesPane'
import { DetailPane } from '../detail/DetailPane'
import { StripMemoryButton } from '../detail/StripMemoryButton'
import { StripNotesButton } from '../detail/StripNotesButton'

interface PaneContentProps {
  pane: MixingPane
  /** The page it is beside. */
  view: MixingView
}

/** One of the panes beside Mixer's pages, with its title and Close: in the workspace, or in a phone's sheet. */
export function PaneContent({ pane, view }: PaneContentProps) {
  const { t } = useTranslation('mixing')
  const { toggle } = useMixingPanes()
  const { mix, isConnected, canControl } = useMixingConsole()
  const { selected, selectedKey } = useMixSelection()
  const isWide = useIsWide()
  const title = usePaneTitle()(pane)
  const stripName = selected ? targetLabel(selected, mix, t) : ''

  return (
    <WorkspacePane
      pane={pane}
      title={title}
      // On a wide screen the guides are a part of Agents.
      onClose={
        pane === 'guides' && isWide ? undefined : () => toggle(pane, false)
      }
      actions={
        pane === 'agent' ? (
          <LargeAgentButton />
        ) : (
          pane === 'detail' &&
          selectedKey && (
            <>
              <StripNotesButton stripKey={selectedKey} name={stripName} />
              <StripMemoryButton name={stripName} />
            </>
          )
        )
      }
    >
      {pane === 'detail' && (
        <DetailPane target={selected} disabled={!isConnected || !canControl} />
      )}
      {pane === 'changes' && <ChangesPane byAgents={view === 'agents'} />}
      {pane === 'agent' && <AgentConversationPane />}
      {pane === 'guides' && <AgentPane />}
    </WorkspacePane>
  )
}
