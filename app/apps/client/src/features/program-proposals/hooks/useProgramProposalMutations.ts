import { useMutation, useQueryClient } from '@tanstack/react-query'

import { PROGRAM_PROPOSALS_KEY } from './programProposalsQueryKey'
import {
  approveProgramProposal,
  proposeProgramChange,
  rejectProgramProposal,
  withdrawProgramProposal,
} from '../service/programProposalsApi'

/** Propose, withdraw, approve and reject; the lists follow each. */
export function useProgramProposalMutations() {
  const queryClient = useQueryClient()
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: PROGRAM_PROPOSALS_KEY })
  const onApproved = (proposal: { scheduleId: number }) => {
    onSuccess()
    queryClient.invalidateQueries({
      queryKey: ['schedule', proposal.scheduleId],
    })
  }

  return {
    propose: useMutation({ mutationFn: proposeProgramChange, onSuccess }),
    withdraw: useMutation({ mutationFn: withdrawProgramProposal, onSuccess }),
    approve: useMutation({
      mutationFn: approveProgramProposal,
      onSuccess: onApproved,
    }),
    reject: useMutation({ mutationFn: rejectProgramProposal, onSuccess }),
  }
}
