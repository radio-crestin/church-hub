import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { useToast } from '~/ui/toast'
import { OpenProposalButton } from './OpenProposalButton'
import {
  PRIMARY_ACTION,
  QUIET_ACTION,
  SECONDARY_ACTION,
} from './proposalButtonClasses'
import { useControlRoomAddTarget } from '../hooks/useControlRoomAddTarget'
import { usePresentProposal } from '../hooks/usePresentProposal'
import { useProposalMutations } from '../hooks/useProposalMutations'
import { useQueueProposal } from '../hooks/useQueueProposal'
import type { Proposal } from '../types'

/**
 * The operator's answers to a waiting proposal: present it, add it to what
 * the control room runs (with `programs.edit`), open it to look at it first,
 * or dismiss it.
 */
export function ProposalAnswerButtons({ proposal }: { proposal: Proposal }) {
  const { t } = useTranslation('proposals')
  const { showToast } = useToast()
  const canAdd = usePermissions().hasPermission('programs.edit')
  const { present } = usePresentProposal()
  const { queue } = useQueueProposal()
  const addTarget = useControlRoomAddTarget()
  const { dismiss } = useProposalMutations()
  const [busy, setBusy] = useState(false)

  const run =
    (action: (proposal: Proposal) => Promise<unknown>) => async () => {
      setBusy(true)
      try {
        await action(proposal)
      } catch {
        showToast(t('actionFailed'), 'error')
      } finally {
        setBusy(false)
      }
    }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={PRIMARY_ACTION}
        disabled={busy}
        onClick={run(present)}
        data-testid="proposal-present"
      >
        {t('actions.presentNow')}
      </button>
      {canAdd && queue && (
        <button
          type="button"
          className={SECONDARY_ACTION}
          disabled={busy}
          onClick={run(queue)}
          data-testid="proposal-queue"
        >
          {addTarget?.isProgram
            ? t('actions.addToPresentation')
            : t('actions.addToQueue')}
        </button>
      )}
      <OpenProposalButton target={proposal.target} />
      <button
        type="button"
        className={`${QUIET_ACTION} ml-auto`}
        disabled={busy}
        onClick={run((p) => dismiss.mutateAsync(p.id))}
        data-testid="proposal-dismiss"
      >
        {t('actions.dismiss')}
      </button>
    </div>
  )
}
