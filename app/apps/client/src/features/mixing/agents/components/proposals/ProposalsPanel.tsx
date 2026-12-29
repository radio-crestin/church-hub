import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { MixReviewStart } from './MixReviewStart'
import { ProposalCard } from './ProposalCard'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import { useActiveMixerId } from '../../../mixers/hooks/useActiveMixerId'
import { mixingErrorKey } from '../../../utils/mixingErrorKey'
import { useMixingTool } from '../../hooks/useMixingTool'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'
import type { ApplyAllResult, MixProposal } from '../../proposalTypes'

interface Decision {
  id: string
  decision: 'apply' | 'dismiss'
}

/**
 * What agents propose (a session whose changes the person approves one by
 * one proposes here instead of changing the mix): the pending ones first, each applied or dismissed by a person, or
 * all those for the connected console at once; then where a Mix review is
 * started, and the latest decided.
 * An applied one is undone in Changes.
 */
export function ProposalsPanel() {
  const { t } = useTranslation('mixing')
  const { isConnected, canControl } = useMixingConsole()
  const mixerId = useActiveMixerId()
  const list = useMixingTool<{ proposals: MixProposal[] }>(
    'proposals',
    'proposal_list',
  )
  const decide = useMixingToolAction<Decision>(
    'proposals',
    'app_proposal_decide',
  )
  const applyAll = useMixingToolAction<object, ApplyAllResult>(
    'proposals',
    'app_proposals_apply_all',
  )
  const proposals = list.data?.proposals ?? []
  const pending = proposals.filter((p) => p.status === 'pending')
  const decided = proposals.filter((p) => p.status !== 'pending')
  const applicable = pending.filter(
    (p) => p.target.kind === 'console' && p.target.id === mixerId,
  )
  const busy = decide.isPending || applyAll.isPending

  const card = (proposal: MixProposal) => {
    const mine = decide.variables?.id === proposal.id
    return (
      <ProposalCard
        key={proposal.id}
        proposal={proposal}
        mixerId={mixerId}
        isConnected={isConnected}
        canControl={canControl}
        onDecide={(decision) => decide.mutate({ id: proposal.id, decision })}
        deciding={busy}
        error={mine ? decide.error : null}
      />
    )
  }

  return (
    <div className="flex flex-col gap-2" data-testid="mixing-proposals">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-40 flex-1 text-sm text-fg-hint">
          {proposals.length > 0
            ? t('agents.proposals.hint')
            : t('agents.proposals.empty')}
        </p>
        {canControl && applicable.length > 1 && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => applyAll.mutate({})}
            disabled={busy}
            data-testid="mixing-proposals-apply-all"
            className="max-md:h-11"
          >
            {t('agents.proposals.applyAll', { count: applicable.length })}
          </Button>
        )}
      </div>
      {applyAll.data && applyAll.data.left.length > 0 && (
        <p className="text-sm text-fg-hint" data-testid="mixing-proposals-left">
          {t('agents.proposals.left', { count: applyAll.data.left.length })}
        </p>
      )}
      {applyAll.isError && (
        <p role="alert" className="text-sm text-fg-hint">
          {t(mixingErrorKey(applyAll.error))}
        </p>
      )}
      {pending.length > 0 && (
        <ul
          className="flex flex-col gap-2"
          data-testid="mixing-proposals-pending"
        >
          {pending.map(card)}
        </ul>
      )}
      <MixReviewStart />
      {decided.length > 0 && (
        <>
          <h4 className="text-xs font-medium text-fg-label">
            {t('agents.proposals.earlier')}
          </h4>
          <ul
            className="flex flex-col gap-2"
            data-testid="mixing-proposals-decided"
          >
            {decided.map(card)}
          </ul>
        </>
      )}
    </div>
  )
}
