import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { ProposalSummary } from './ProposalSummary'
import {
  PRIMARY_ACTION,
  QUIET_ACTION,
  SECONDARY_ACTION,
} from './proposalButtonClasses'
import type { Proposal } from '../types'

interface IncomingProposalRowProps {
  proposal: Proposal
  onPresent: (proposal: Proposal) => Promise<void>
  /** Absent when this user may not add to the queue or presentation. */
  onQueue?: (proposal: Proposal) => Promise<void>
  queueLabel: string
  onDismiss: (proposal: Proposal) => Promise<unknown>
}

/** A waiting proposal, for the operator: present it, add it, or dismiss it. */
export function IncomingProposalRow({
  proposal,
  onPresent,
  onQueue,
  queueLabel,
  onDismiss,
}: IncomingProposalRowProps) {
  const { t } = useTranslation('proposals')
  const { showToast } = useToast()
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
    <li
      className="flex flex-col gap-2 px-3 py-3"
      data-testid="incoming-proposal"
    >
      <ProposalSummary proposal={proposal} showProposer />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={PRIMARY_ACTION}
          disabled={busy}
          onClick={run(onPresent)}
          data-testid="proposal-present"
        >
          {t('actions.presentNow')}
        </button>
        {onQueue && (
          <button
            type="button"
            className={SECONDARY_ACTION}
            disabled={busy}
            onClick={run(onQueue)}
            data-testid="proposal-queue"
          >
            {queueLabel}
          </button>
        )}
        <button
          type="button"
          className={`${QUIET_ACTION} ml-auto`}
          disabled={busy}
          onClick={run(onDismiss)}
          data-testid="proposal-dismiss"
        >
          {t('actions.dismiss')}
        </button>
      </div>
    </li>
  )
}
