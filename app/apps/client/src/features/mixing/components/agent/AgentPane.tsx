import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PagesPanel } from '../../agents/components/pages/PagesPanel'
import { SundayPanel } from '../../agents/components/playbooks/SundayPanel'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { MixChange } from '../../types'
import { ChangeLog } from '../changes/ChangeLog'

const byAgent = (change: MixChange) => change.source === 'ai'

const TABS = ['changes', 'pages'] as const
type AgentTab = (typeof TABS)[number]

/**
 * The agent pane: the Sunday's playbooks with how far each is today and
 * the open one's checklist, then what agents changed (each with Undo, from the same change log the Changes
 * view shows) and the pages they made.
 */
export function AgentPane() {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const [tab, setTab] = useState<AgentTab>('changes')
  return (
    <div className="flex min-h-full flex-col gap-3 p-3">
      <SundayPanel />
      <SegmentedTabs
        label={t('agents.tabs.label')}
        options={TABS}
        value={tab}
        onChange={setTab}
        optionLabel={(option) => t(`agents.tabs.${option}`)}
        testId="mixing-agent-tab"
      />
      {tab === 'changes' && (
        <>
          <p className="text-sm text-fg-hint">{t('agent.hint')}</p>
          <ChangeLog
            only={byAgent}
            empty={t('agent.empty')}
            testId="mixing-agent-changes"
          />
        </>
      )}
      {tab === 'pages' && <PagesPanel canControl={canControl} />}
    </div>
  )
}
