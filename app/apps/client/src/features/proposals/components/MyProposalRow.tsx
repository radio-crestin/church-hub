import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { OpenProposalButton } from './OpenProposalButton'
import { ProposalSummary } from './ProposalSummary'
import { QUIET_ACTION } from './proposalButtonClasses'
import { useProposalMutations } from '../hooks/useProposalMutations'
import type { Proposal } from '../types'

/** One of the proposer's own: where it stands, Open, and Withdraw while it waits. */
export function MyProposalRow({ proposal }: { proposal: Proposal }) {
  const { t } = useTranslation('proposals')
  const { showToast } = useToast()
  const { withdraw } = useProposalMutations()
  const waiting = proposal.state === 'waiting'

  const handleWithdraw = () =>
    withdraw.mutate(proposal.id, {
      onError: () => showToast(t('actionFailed'), 'error'),
    })

  return (
    <li
      className="flex items-start gap-3 px-3 py-3"
      data-testid="my-proposal"
      data-state={proposal.state}
    >
      <div className="min-w-0 flex-1">
        <ProposalSummary proposal={proposal} showProposer={false} />
        <p className="mt-1 text-xs text-fg-label" data-testid="proposal-state">
          {t(`state.${proposal.state}`)}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 md:flex-row md:items-center">
        <OpenProposalButton target={proposal.target} />
        {waiting && (
          <button
            type="button"
            className={QUIET_ACTION}
            disabled={withdraw.isPending}
            onClick={handleWithdraw}
            data-testid="proposal-withdraw"
          >
            {t('actions.withdraw')}
          </button>
        )}
      </div>
    </li>
  )
}
