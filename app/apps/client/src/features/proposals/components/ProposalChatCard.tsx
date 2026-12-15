import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ProposalAnswerButtons } from './ProposalAnswerButtons'
import { ProposalSummary } from './ProposalSummary'
import { useProposalRole } from '../hooks/useProposalRole'
import { useProposals } from '../hooks/useProposals'
import type { ProposalRecord } from '../types'

interface ProposalChatCardProps {
  proposalId: string
  /** The proposal as the chat last read it; null past its service day. */
  proposal: ProposalRecord | null
  /** Its title as proposed, kept by the message once the proposal is gone. */
  title: string
}

/**
 * A proposal as a message in the chat: what was proposed and its note; while
 * it waits, the operator's answers; after, how it was answered.
 */
export function ProposalChatCard({
  proposalId,
  proposal,
  title,
}: ProposalChatCardProps) {
  const { t } = useTranslation('proposals')
  const { canAnswer } = useProposalRole()
  const { data: proposals } = useProposals()
  const live = proposals?.find((p) => p.id === proposalId)
  const shown = live ?? proposal
  const state = shown?.state ?? 'expired'
  const answeredBy =
    shown?.decidedBy && state !== 'withdrawn' ? ` · ${shown.decidedBy}` : ''

  return (
    <div
      data-testid="chat-proposal-card"
      data-state={state}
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
        {shown ? (
          <ProposalSummary
            proposal={shown}
            showProposer={false}
            showTime={false}
          />
        ) : (
          <p className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
            {title}
          </p>
        )}
      </div>
      {canAnswer && live?.state === 'waiting' ? (
        <ProposalAnswerButtons proposal={live} />
      ) : (
        <p className="text-xs text-fg-label" data-testid="proposal-state">
          {t(`state.${state}`)}
          {answeredBy}
        </p>
      )}
    </div>
  )
}
