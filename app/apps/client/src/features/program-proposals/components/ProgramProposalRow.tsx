import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ProgramProposalAnswer } from './ProgramProposalAnswer'
import { ProgramProposalStateLine } from './ProgramProposalStateLine'
import { useProgramProposalMutations } from '../hooks/useProgramProposalMutations'
import type { ProgramProposal } from '../types'
import { changeSummary } from '../utils/changeSummary'

interface ProgramProposalRowProps {
  proposal: ProgramProposal
  /** A lead's or an admin's row: who proposed it, and the answers. */
  asApprover: boolean
}

/** One proposed change: what, who and their note; the answer or the state. */
export function ProgramProposalRow({
  proposal,
  asApprover,
}: ProgramProposalRowProps) {
  const { t } = useTranslation('schedules')
  const { withdraw } = useProgramProposalMutations()
  const waiting = proposal.state === 'waiting'
  const byline = [
    asApprover ? proposal.proposedBy.name : null,
    proposal.note ? `“${proposal.note}”` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <li
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-2.5 first:border-t-0"
      data-testid="program-proposal"
      data-state={proposal.state}
    >
      <div className="min-w-0 flex-[1_1_12rem]">
        <p className="text-sm text-fg break-words">
          {changeSummary(t, proposal.change)}
        </p>
        {byline && (
          <p className="text-xs text-fg-label break-words">{byline}</p>
        )}
        {!asApprover && <ProgramProposalStateLine proposal={proposal} />}
      </div>
      {asApprover && waiting && <ProgramProposalAnswer id={proposal.id} />}
      {!asApprover && waiting && (
        <Button
          variant="ghost"
          size="sm"
          disabled={withdraw.isPending}
          onClick={() => withdraw.mutate(proposal.id)}
          data-testid="program-proposal-withdraw"
        >
          {t('proposals.withdraw')}
        </Button>
      )}
    </li>
  )
}
