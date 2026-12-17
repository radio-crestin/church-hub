import { useMemo } from 'react'

import { useProgramProposalRole } from './useProgramProposalRole'
import { useProgramProposals } from './useProgramProposals'

/** How many proposals wait on each program, for who approves them. */
export function useWaitingCounts(): Map<number, number> {
  const { canApprove } = useProgramProposalRole()
  const { data } = useProgramProposals()
  return useMemo(() => {
    const counts = new Map<number, number>()
    if (!canApprove) return counts
    for (const proposal of data ?? []) {
      if (proposal.state !== 'waiting') continue
      counts.set(
        proposal.scheduleId,
        (counts.get(proposal.scheduleId) ?? 0) + 1,
      )
    }
    return counts
  }, [canApprove, data])
}
