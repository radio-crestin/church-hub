import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { OpenProposalButton } from './OpenProposalButton'
import { ProposalAnswerButtons } from './ProposalAnswerButtons'
import { ProposalSummary } from './ProposalSummary'
import { useProposalRole } from '../hooks/useProposalRole'
import { useProposals } from '../hooks/useProposals'
import type { ProposalCard } from '../types'

/**
 * A proposal as a message in the chat: what was proposed and its note; while
 * it waits, the operator's answers; after, how it was answered. Open (or a
 * click on it) leads to the song or passage.
 */
export function ProposalChatCard({ proposal }: { proposal: ProposalCard }) {
  const { t } = useTranslation('proposals')
  const { canAnswer } = useProposalRole()
  const { data: proposals } = useProposals()
  const live = proposals?.find((p) => p.id === proposal.id)
  const shown = live ?? proposal
  const answeredBy =
    shown.decidedBy && shown.state !== 'withdrawn'
      ? ` · ${shown.decidedBy}`
      : ''

  return (
    <div
      data-testid="chat-proposal-card"
      data-state={shown.state}
      className="flex w-full max-w-sm flex-col gap-2 rounded-lg border border-line bg-panel px-3 py-2.5"
    >
      <div className="flex items-start gap-2">
        <Inbox
          size={16}
          strokeWidth={1.5}
          aria-hidden
          className="mt-0.5 shrink-0 text-fg-label"
        />
        <span className="sr-only">{t('card.label')}</span>
        <ProposalSummary
          proposal={shown}
          showProposer={false}
          showTime={false}
        />
      </div>
      {canAnswer && live?.state === 'waiting' ? (
        <ProposalAnswerButtons proposal={live} />
      ) : (
        <div className="flex items-center gap-2">
          <p
            className="min-w-0 flex-1 text-xs text-fg-label"
            data-testid="proposal-state"
          >
            {t(`state.${shown.state}`)}
            {answeredBy}
          </p>
          <OpenProposalButton target={shown.target} />
        </div>
      )}
    </div>
  )
}
