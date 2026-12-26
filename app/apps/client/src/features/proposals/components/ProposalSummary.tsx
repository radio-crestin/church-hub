import { useTranslation } from 'react-i18next'

import { useOpenProposal } from '../hooks/useOpenProposal'
import type { ProposalCard, ProposalRecord } from '../types'
import { proposalTime } from '../utils/proposalTime'

/**
 * What was proposed, by whom and when, and its note: one row's text. A click
 * opens the song or passage, to look at it before answering.
 */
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
  const open = useOpenProposal()
  const { target } = proposal
  const slide =
    target.kind === 'song' && target.slideIndex !== null
      ? t('slide', { number: target.slideIndex + 1 })
      : null
  const where = target.kind === 'bible' ? target.translationAbbreviation : slide
  return (
    <button
      type="button"
      className="-mx-1.5 -my-1 block min-w-0 flex-1 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      data-tooltip={t(
        target.kind === 'song' ? 'actions.openSong' : 'actions.openPassage',
      )}
      onClick={() => open(target)}
      data-testid="proposal-summary"
    >
      <span className="flex items-baseline gap-2">
        <span
          className="min-w-0 flex-1 truncate text-sm font-medium text-fg"
          data-testid="proposal-title"
        >
          {proposal.title}
        </span>
        {showTime && (
          <time className="shrink-0 text-xs tabular-nums text-fg-hint">
            {proposalTime(proposal.createdAt)}
          </time>
        )}
      </span>
      {(where || proposal.detail) && (
        <span className="block truncate text-xs text-fg-hint">
          {[where, proposal.detail].filter(Boolean).join(' · ')}
        </span>
      )}
      {proposal.note && (
        <span
          className="mt-1 block text-sm text-fg-body"
          data-testid="proposal-note"
        >
          {proposal.note}
        </span>
      )}
      {showProposer && (
        <span className="mt-0.5 block text-xs text-fg-hint">
          {proposal.proposedBy?.name}
        </span>
      )}
    </button>
  )
}
