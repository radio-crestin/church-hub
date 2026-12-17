import { useTranslation } from 'react-i18next'

import { ApproveAllProposals } from './ApproveAllProposals'
import { ProgramProposalRow } from './ProgramProposalRow'
import { WaitingCount } from './WaitingCount'
import { useProgramProposalRole } from '../hooks/useProgramProposalRole'
import { useScheduleProposals } from '../hooks/useScheduleProposals'

/** The answered proposals a proposer still sees, newest first. */
const ANSWERED_SHOWN = 5
/** From how many waiting changes a lead is offered to approve them all. */
const APPROVE_ALL_FROM = 2

/**
 * Above a program's items: for a lead or an admin, the changes waiting for
 * them, all approved at once when there are several; for who proposes, their own, waiting and lately answered. Nothing
 * when there are none.
 */
export function ProgramProposalsPanel({ scheduleId }: { scheduleId: number }) {
  const { t } = useTranslation('schedules')
  const { canApprove, canPropose } = useProgramProposalRole()
  const { waiting, answered } = useScheduleProposals(scheduleId)
  const shown = canApprove
    ? waiting
    : [...waiting, ...answered.slice(0, ANSWERED_SHOWN)]
  if ((!canApprove && !canPropose) || shown.length === 0) return null

  return (
    <section
      className="mb-3 rounded-lg border border-line-strong px-3 py-2"
      aria-label={
        canApprove ? t('proposals.panel.waiting') : t('proposals.panel.mine')
      }
      data-testid="program-proposals-panel"
    >
      <div className="flex items-center gap-2 pt-0.5 pb-1">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
          {canApprove
            ? t('proposals.panel.waiting')
            : t('proposals.panel.mine')}
          {canApprove && <WaitingCount count={waiting.length} />}
        </h3>
        {canApprove && waiting.length >= APPROVE_ALL_FROM && (
          <ApproveAllProposals scheduleId={scheduleId} />
        )}
      </div>
      <ul className="max-h-72 overflow-y-auto">
        {shown.map((proposal) => (
          <ProgramProposalRow
            key={proposal.id}
            proposal={proposal}
            asApprover={canApprove}
          />
        ))}
      </ul>
    </section>
  )
}
