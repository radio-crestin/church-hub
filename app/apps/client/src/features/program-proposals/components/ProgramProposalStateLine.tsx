import { useTranslation } from 'react-i18next'

import type { ProgramProposalCard } from '../types'

/** How a proposal stands: waiting, or answered by whom, and why not. */
export function ProgramProposalStateLine({
  proposal,
}: {
  proposal: ProgramProposalCard
}) {
  const { t } = useTranslation('schedules')
  const by =
    proposal.decidedBy && proposal.state !== 'withdrawn'
      ? ` · ${proposal.decidedBy}`
      : ''
  return (
    <p className="text-xs text-fg-label" data-testid="program-proposal-state">
      <span
        className={proposal.state === 'waiting' ? '' : 'font-medium text-fg'}
      >
        {t(`proposals.state.${proposal.state}`)}
      </span>
      {by}
      {proposal.reason && (
        <span className="block text-fg-hint">“{proposal.reason}”</span>
      )}
    </p>
  )
}
