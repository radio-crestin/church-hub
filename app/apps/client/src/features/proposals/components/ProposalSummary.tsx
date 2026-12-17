import { useTranslation } from 'react-i18next'

import type { ProposalCard, ProposalRecord } from '../types'
import { proposalTime } from '../utils/proposalTime'

/** What was proposed, by whom and when, and its note: one row's text. */
export function ProposalSummary({
  proposal,
  showProposer,
  showTime = true,
}: {
  /** A chat card's has no proposer: its message names them. */
  proposal: ProposalCard & Partial<Pick<ProposalRecord, 'proposedBy'>>
  showProposer: boolean
  /** Left out where the time shows already (a chat card's header). */
  showTime?: boolean
}) {
  const { t } = useTranslation('proposals')
  const { target } = proposal
  const slide =
    target.kind === 'song' && target.slideIndex !== null
      ? t('slide', { number: target.slideIndex + 1 })
      : null
  const where = target.kind === 'bible' ? target.translationAbbreviation : slide
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline gap-2">
        <p
          className="min-w-0 flex-1 truncate text-sm font-medium text-fg"
          data-testid="proposal-title"
        >
          {proposal.title}
        </p>
        {showTime && (
          <time className="shrink-0 text-xs tabular-nums text-fg-hint">
            {proposalTime(proposal.createdAt)}
          </time>
        )}
      </div>
      {(where || proposal.detail) && (
        <p className="truncate text-xs text-fg-hint">
          {[where, proposal.detail].filter(Boolean).join(' · ')}
        </p>
      )}
      {proposal.note && (
        <p className="mt-1 text-sm text-fg-body" data-testid="proposal-note">
          {proposal.note}
        </p>
      )}
      {showProposer && (
        <p className="mt-0.5 text-xs text-fg-hint">
          {proposal.proposedBy?.name}
        </p>
      )}
    </div>
  )
}
