import { useQuery } from '@tanstack/react-query'

import { PROPOSALS_KEY } from './proposalsQueryKey'
import { useProposalRole } from './useProposalRole'
import { getProposals } from '../service/proposalsApi'

/**
 * This service day's proposals, newest first, kept fresh by the
 * `proposals_changed` ping: everyone's for who answers, one's own for who
 * proposes; nothing is asked for anyone else.
 */
export function useProposals() {
  const { canPropose, canAnswer } = useProposalRole()
  return useQuery({
    queryKey: PROPOSALS_KEY,
    queryFn: getProposals,
    enabled: canPropose || canAnswer,
  })
}
