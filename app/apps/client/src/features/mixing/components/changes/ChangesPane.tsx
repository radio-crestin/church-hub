import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AgentChanges } from './AgentChanges'
import { ChangeLog } from './ChangeLog'
import { ChangesTools } from './ChangesTools'
import { ComparePanel } from './ComparePanel'
import { SavedSnapshots } from './SavedSnapshots'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { useMixComparison } from '../../hooks/useMixComparison'
import { useMixLocators } from '../../hooks/useMixLocators'
import { useMixScenes } from '../../hooks/useMixScenes'
import { useMixSelection } from '../../hooks/useMixSelection'
import { CHANGE_SCOPES, useShownAgent } from '../../hooks/useShownAgent'

/** What the pane lists: every change, or the snapshots alone. */
const LISTS = ['all', 'snapshots'] as const

interface ChangesPaneProps {
  /** Beside the Agents view: offers only the shown agent's changes. */
  byAgents: boolean
}

/**
 * The Changes pane: a snapshot and a marker over every change to the mixer, as
 * a short list with Undo, with the snapshots and markers to go back to. Its
 * second tab has the snapshots alone, and all one can do with them; one that
 * is compared shows over the list. Beside Agents it lists what the shown
 * agent changed.
 */
export function ChangesPane({ byAgents }: ChangesPaneProps) {
  const { t } = useTranslation('mixing')
  const { select } = useMixSelection()
  const { comparison, compare } = useMixComparison()
  const { data: snapshots } = useMixScenes({ kind: 'snapshot' })
  const { data: markers } = useMixLocators()
  const shown = useShownAgent()
  const agent = byAgents ? shown.agent : null
  const [list, setList] = useState<(typeof LISTS)[number]>('all')
  return (
    <div className="flex min-w-0 flex-col gap-3 px-3 py-1 [&>*]:shrink-0">
      {!byAgents && (
        <SegmentedTabs
          label={t('changes.lists.label')}
          options={LISTS}
          value={list}
          onChange={setList}
          optionLabel={(option) => t(`changes.lists.${option}`)}
          testId="mixing-changes-list"
          size="sm"
        />
      )}
      {list === 'all' && <ChangesTools />}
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
      {list === 'snapshots' ? (
        <SavedSnapshots />
      ) : agent && shown.scope !== 'everyone' ? (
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
