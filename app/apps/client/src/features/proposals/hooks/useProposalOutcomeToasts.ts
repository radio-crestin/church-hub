import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useProposalRole } from './useProposalRole'
import { useProposals } from './useProposals'
import type { ProposalState } from '../types'

/**
 * Tells the proposer, wherever they are in the app, when the control room
 * answers one of their proposals: shown on screen, added, or dismissed.
 */
export function useProposalOutcomeToasts() {
  const { t } = useTranslation('proposals')
  const { showToast } = useToast()
  const { canPropose } = useProposalRole()
  const { data: proposals } = useProposals()
  const seen = useRef<Map<string, ProposalState> | null>(null)

  useEffect(() => {
    if (!canPropose || !proposals) return
    const before = seen.current
    seen.current = new Map(proposals.map((p) => [p.id, p.state]))
    if (!before) return
    for (const proposal of proposals) {
      if (before.get(proposal.id) !== 'waiting') continue
      if (proposal.state === 'waiting') continue
      showToast(
        t(`outcome.${proposal.state}`, { title: proposal.title }),
        proposal.state === 'dismissed' ? 'info' : 'success',
      )
    }
  }, [canPropose, proposals, showToast, t])
}
