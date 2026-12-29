import { useTranslation } from 'react-i18next'

import { AgentChanges } from './AgentChanges'
import { ChangeLog } from './ChangeLog'
import { ChangesTools } from './ChangesTools'
import { ComparePanel } from './ComparePanel'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { useMixComparison } from '../../hooks/useMixComparison'
import { useMixLocators } from '../../hooks/useMixLocators'
import { useMixScenes } from '../../hooks/useMixScenes'
import { useMixSelection } from '../../hooks/useMixSelection'
import { CHANGE_SCOPES, useShownAgent } from '../../hooks/useShownAgent'

interface ChangesPaneProps {
  /** Beside the Agents view: offers only the shown agent's changes. */
  byAgents: boolean
}

/** The Changes pane: undo, redo, a snapshot and a marker over every change to the mixer as a short list with Undo, and the snapshots and markers to go back to. Beside the Agents view it also lists only what the shown agent changed. A snapshot compared from the browser shows above it. */
export function ChangesPane({ byAgents }: ChangesPaneProps) {
  const { t } = useTranslation('mixing')
  const { select } = useMixSelection()
  const { comparison, compare } = useMixComparison()
  const { data: snapshots } = useMixScenes({ kind: 'snapshot' })
  const { data: markers } = useMixLocators()
  const shown = useShownAgent()
  const agent = byAgents ? shown.agent : null
  return (
    <div className="flex min-w-0 flex-col gap-3 px-3 py-1 [&>*]:shrink-0">
      <ChangesTools />
      {agent && (
        <SegmentedTabs
          label={t('changes.scope.label')}
          options={CHANGE_SCOPES}
          value={shown.scope}
          onChange={shown.setScope}
          optionLabel={(scope) =>
            t(`changes.scope.${scope}`, { agent: agent.label })
          }
          testId="mixing-changes-scope"
          size="sm"
        />
      )}
      {comparison && (
        <ComparePanel comparison={comparison} onClose={() => compare(null)} />
      )}
      {agent && shown.scope !== 'everyone' ? (
        <AgentChanges agent={agent} scope={shown.scope} />
      ) : (
        <ChangeLog
          onSelectStrip={select}
          empty={t('changes.empty')}
          testId="mixing-changes"
          snapshots={snapshots}
          markers={markers}
        />
      )}
    </div>
  )
}
