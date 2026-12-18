import { useMutation, useQueryClient } from '@tanstack/react-query'

import { CREATE_PROPOSAL_KEY, PROPOSALS_KEY } from './proposalsQueryKey'
import {
  acceptProposal,
  createProposal,
  dismissProposal,
  withdrawProposal,
} from '../service/proposalsApi'

/** Propose, withdraw, accept and dismiss; the list follows each. */
export function useProposalMutations() {
  const queryClient = useQueryClient()
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: PROPOSALS_KEY })

  return {
    create: useMutation({
      mutationKey: CREATE_PROPOSAL_KEY,
      mutationFn: createProposal,
      onSuccess,
    }),
    withdraw: useMutation({ mutationFn: withdrawProposal, onSuccess }),
    accept: useMutation({ mutationFn: acceptProposal, onSuccess }),
    dismiss: useMutation({ mutationFn: dismissProposal, onSuccess }),
  }
}
