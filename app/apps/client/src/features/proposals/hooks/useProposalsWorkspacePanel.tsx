import { useTranslation } from 'react-i18next'

import { SIDE_PANEL_MAX_WIDTH, type WorkspacePanel } from '~/features/workspace'
import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { useProposalRole } from './useProposalRole'
import { ProposalsCount } from '../components/ProposalsCount'
import { ProposalsPanel } from '../components/ProposalsPanel'

export const PROPOSALS_PANEL_ID = 'proposals'

/**
 * A page's Propuneri panel, beside Marcaje: on a computer it folds like
 * Marcaje (the device keeps it per page), on a phone it is a tab with how
 * many wait. Only who may propose or answer has it.
 */
export function useProposalsWorkspacePanel(
  workspaceId: string,
  isLargeScreen: boolean,
): WorkspacePanel {
  const { t } = useTranslation('proposals')
  const { canPropose, canAnswer } = useProposalRole()
  const [isOpen, setOpen] = usePersistedBoolean(
    `${workspaceId}:proposals-open`,
    true,
  )
  const isCollapsed = isLargeScreen && !isOpen
  return {
    id: PROPOSALS_PANEL_ID,
    title: t('panel.title'),
    available: canPropose || canAnswer,
    maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
    collapsed: isCollapsed,
    tabBadge: <ProposalsCount testId="proposals-tab-count" />,
    render: () => (
      <ProposalsPanel
        isCollapsed={isCollapsed}
        onToggleCollapse={isLargeScreen ? () => setOpen(!isOpen) : undefined}
      />
    ),
  }
}
