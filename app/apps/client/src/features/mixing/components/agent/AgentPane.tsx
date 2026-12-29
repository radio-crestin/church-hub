import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { AgentPaneSection } from './AgentPaneSection'
import { HiddenSections } from './HiddenSections'
import { useSectionMenu } from './useSectionMenu'
import { PagesPanel } from '../../agents/components/pages/PagesPanel'
import { SundayPanel } from '../../agents/components/playbooks/SundayPanel'
import { SundaySummary } from '../../agents/components/playbooks/SundaySummary'
import { ProposalsPanel } from '../../agents/components/proposals/ProposalsPanel'
import { useAgentPaneLayout } from '../../agents/hooks/useAgentPaneLayout'
import type {
  AgentPaneSectionId,
  AgentPaneSection as Section,
} from '../../agents/paneLayoutTypes'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import type { ChangeLogFilter } from '../../types'
import { ChangeLog } from '../changes/ChangeLog'

const BY_AGENTS: ChangeLogFilter = { source: 'ai' }

/**
 * The agent pane: the Sunday's playbooks with how far each is today and the
 * open one's checklist, what agents propose (Apply, Dismiss, Apply all), what agents changed (each with Undo, from the same
 * change log the Changes view shows) and the pages they made. Each section
 * folds shut, moves up or down, to the bottom half (scrolled apart) or the
 * top one, and hides, as the user or an agent lays it out (agent_pane_layout).
 */
export function AgentPane() {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const { toggle } = useMixingPanes()
  const { sections, change, reset } = useAgentPaneLayout()
  const menuOf = useSectionMenu(sections ?? [], change, reset)
  if (!sections) return null

  const body: Record<AgentPaneSectionId, ReactNode> = {
    playbooks: <SundayPanel />,
    proposals: <ProposalsPanel />,
    changes: (
      <>
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-sm text-fg-hint">
            {t('agent.hint')}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="max-md:h-11"
            onClick={() => toggle('changes', true)}
            data-testid="mixing-agent-all-changes"
          >
            {t('changes.lists.all')}
          </Button>
        </div>
        <ChangeLog
          filter={BY_AGENTS}
          empty={t('agent.empty')}
          testId="mixing-agent-changes"
        />
      </>
    ),
    pages: <PagesPanel canControl={canControl} />,
  }
  const shown = sections.filter((section) => section.shown)
  const region = (place: Section['place']) => {
    const inIt = shown.filter((section) => section.place === place)
    if (inIt.length === 0) return null
    const fills = inIt.some((section) => section.open)
    return (
      <div
        data-testid={`mixing-agent-${place}`}
        className={`flex min-h-0 flex-col gap-3 overflow-auto p-3 scrollbar-thin ${
          fills ? 'flex-1' : 'shrink-0'
        } ${place === 'bottom' ? 'border-t border-line' : ''}`}
      >
        {inIt.map((section) => (
          <AgentPaneSection
            key={section.id}
            id={section.id}
            title={t(`agents.pane.sections.${section.id}`)}
            open={section.open}
            onToggle={() =>
              change({ sections: [{ id: section.id, open: !section.open }] })
            }
            summary={section.id === 'playbooks' ? <SundaySummary /> : null}
            menuLabel={t('agents.pane.menu', {
              section: t(`agents.pane.sections.${section.id}`),
            })}
            menu={menuOf(section)}
          >
            {body[section.id]}
          </AgentPaneSection>
        ))}
      </div>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {region('top')}
      {region('bottom')}
      <HiddenSections
        hidden={sections.filter((section) => !section.shown)}
        onShow={(id) => change({ sections: [{ id, shown: true }] })}
      />
    </div>
  )
}
