import { useMutation, useQueryClient } from '@tanstack/react-query'

import { PROGRAM_PROPOSALS_KEY } from './programProposalsQueryKey'
import {
  approveAllProgramProposals,
  approveProgramProposal,
  proposeProgramChange,
  rejectProgramProposal,
  withdrawProgramProposal,
} from '../service/programProposalsApi'

/** Propose, withdraw, approve (one or all) and reject; the lists follow each. */
export function useProgramProposalMutations() {
  const queryClient = useQueryClient()
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: PROGRAM_PROPOSALS_KEY })
  const onApproved = (scheduleId: number) => {
    onSuccess()
    queryClient.invalidateQueries({ queryKey: ['schedule', scheduleId] })
  }

  return {
    propose: useMutation({ mutationFn: proposeProgramChange, onSuccess }),
    withdraw: useMutation({ mutationFn: withdrawProgramProposal, onSuccess }),
    approve: useMutation({
      mutationFn: approveProgramProposal,
      onSuccess: (proposal) => onApproved(proposal.scheduleId),
    }),
    approveAll: useMutation({
      mutationFn: approveAllProgramProposals,
      onSuccess: (_, scheduleId) => onApproved(scheduleId),
    }),
    reject: useMutation({ mutationFn: rejectProgramProposal, onSuccess }),
  }
}
