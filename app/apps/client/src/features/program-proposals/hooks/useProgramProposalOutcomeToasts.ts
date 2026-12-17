import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useProgramProposalRole } from './useProgramProposalRole'
import { useProgramProposals } from './useProgramProposals'
import type { ProgramProposalState } from '../types'

/**
 * Tells the proposer, wherever they are in the app, when a lead or an
 * admin answers one of their program proposals.
 */
export function useProgramProposalOutcomeToasts() {
  const { t } = useTranslation('schedules')
  const { showToast } = useToast()
  const { canPropose } = useProgramProposalRole()
  const { data: proposals } = useProgramProposals()
  const seen = useRef<Map<string, ProgramProposalState> | null>(null)

  useEffect(() => {
    if (!canPropose || !proposals) return
    const before = seen.current
    seen.current = new Map(proposals.map((p) => [p.id, p.state]))
    if (!before) return
    for (const proposal of proposals) {
      if (before.get(proposal.id) !== 'waiting') continue
      if (proposal.state !== 'approved' && proposal.state !== 'rejected') {
        continue
      }
      showToast(
        t(`proposals.outcome.${proposal.state}`, {
          program: proposal.scheduleTitle,
          reason: proposal.reason ?? '',
          context: proposal.reason ? 'reason' : undefined,
        }),
        proposal.state === 'approved' ? 'success' : 'info',
      )
    }
  }, [canPropose, proposals, showToast, t])
}
