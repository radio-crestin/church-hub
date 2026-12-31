import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  SIDE_PANEL_MAX_WIDTH,
  useWorkspaceSection,
  type WorkspacePanel,
} from '~/features/workspace'
import { useProposalRole } from './useProposalRole'
import { ProposalsCount } from '../components/ProposalsCount'
import { ProposalsPanel } from '../components/ProposalsPanel'

export const PROPOSALS_PANEL_ID = 'proposals'

/**
 * A page's Propuneri panel, beside Marcaje: on a computer a section the bar
 * shows and hides (the device keeps it per page), on a phone a tab, each with
 * how many wait. Only who may propose or answer has it.
 */
export function useProposalsWorkspacePanel(
  workspaceId: string,
  isLargeScreen: boolean,
): WorkspacePanel {
  const { t } = useTranslation('proposals')
  const { canPropose, canAnswer } = useProposalRole()
  const section = useWorkspaceSection(
    `${workspaceId}:proposals-open`,
    Inbox,
    true,
  )
  return {
    id: PROPOSALS_PANEL_ID,
    title: t('panel.title'),
    available: canPropose || canAnswer,
    maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
    section: {
      ...section,
      badge: <ProposalsCount testId="proposals-bar-count" size="small" />,
    },
    tabBadge: <ProposalsCount testId="proposals-tab-count" />,
    render: () => (
      <ProposalsPanel
        onHide={isLargeScreen ? () => section.setShown(false) : undefined}
      />
    ),
  }
}
