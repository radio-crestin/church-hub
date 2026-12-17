import { useQuery } from '@tanstack/react-query'

import { PROGRAM_PROPOSALS_KEY } from './programProposalsQueryKey'
import { useProgramProposalRole } from './useProgramProposalRole'
import { getProgramProposals } from '../service/programProposalsApi'

/**
 * The proposals of every program of the last 30 days, kept fresh by the
 * `program_proposals_changed` ping: everyone's for who approves, one's own
 * for who proposes; nothing is asked for anyone else.
 */
export function useProgramProposals() {
  const { canPropose, canApprove } = useProgramProposalRole()
  return useQuery({
    queryKey: PROGRAM_PROPOSALS_KEY,
    queryFn: () => getProgramProposals(),
    enabled: canPropose || canApprove,
  })
}
