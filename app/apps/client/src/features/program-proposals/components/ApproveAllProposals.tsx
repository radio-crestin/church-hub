import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { useProgramProposalMutations } from '../hooks/useProgramProposalMutations'

const logger = createLogger('program-proposals')

/**
 * Approves every change waiting on a program at once; the ones the program
 * changed under stay in the list, to answer one by one.
 */
export function ApproveAllProposals({ scheduleId }: { scheduleId: number }) {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const { approveAll } = useProgramProposalMutations()

  const approve = () =>
    approveAll.mutate(scheduleId, {
      onSuccess: ({ approved, stale }) =>
        stale.length > 0
          ? showToast(
              t('proposals.messages.approvedSomeStale', {
                count: approved.length,
              }),
              'info',
            )
          : showToast(
              t('proposals.messages.approvedAll', { count: approved.length }),
              'success',
            ),
      onError: (error) => {
        logger.error('Approve all failed', error)
        showToast(t('messages.error'), 'error')
      },
    })

  return (
    <Button
      variant="secondary"
      size="sm"
      className="ml-auto"
      disabled={approveAll.isPending}
      onClick={approve}
      data-testid="program-proposals-approve-all"
    >
      {t('proposals.answer.approveAll')}
    </Button>
  )
}
