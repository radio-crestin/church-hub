import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { useProgramProposalMutations } from '../hooks/useProgramProposalMutations'
import { REJECT_REASON_MAX } from '../types'

const FIELD_CLASS =
  'h-9 min-w-0 flex-1 rounded-[10px] bg-field px-3 text-base text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus lg:text-sm'

/**
 * Approve (applied to the program) or reject; rejecting asks first for an
 * optional reason the proposer reads.
 */
export function ProgramProposalAnswer({ id }: { id: string }) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const { approve, reject } = useProgramProposalMutations()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const busy = approve.isPending || reject.isPending
  const failed = (error: Error) =>
    showToast(
      (error as { status?: number }).status === 409
        ? t('proposals.messages.stale')
        : t('messages.error'),
      'error',
    )

  if (rejecting) {
    return (
      <div className="flex w-full items-center gap-2">
        <input
          type="text"
          value={reason}
          maxLength={REJECT_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('proposals.answer.reasonPlaceholder')}
          aria-label={t('proposals.answer.reason')}
          className={FIELD_CLASS}
          data-testid="program-proposal-reason"
        />
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setRejecting(false)}
        >
          {t('proposals.answer.cancel')}
        </Button>
        <Button
          variant="danger"
          size="sm"
          disabled={busy}
          onClick={() =>
            reject.mutate(
              { id, reason: reason.trim() || undefined },
              { onError: failed },
            )
          }
          data-testid="program-proposal-reject-confirm"
        >
          {t('proposals.answer.reject')}
        </Button>
      </div>
    )
  }

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        onClick={() => setRejecting(true)}
        data-testid="program-proposal-reject"
      >
        {t('proposals.answer.reject')}
      </Button>
      <Button
        variant="primary"
        size="sm"
        disabled={busy}
        onClick={() => approve.mutate(id, { onError: failed })}
        data-testid="program-proposal-approve"
      >
        {t('proposals.answer.approve')}
      </Button>
    </div>
  )
}
