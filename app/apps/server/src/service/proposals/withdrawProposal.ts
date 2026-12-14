import { deleteProposal } from './deleteProposals'
import { ProposalError } from './ProposalError'
import { proposalsChanged } from './proposalsChanged'
import { waitingProposal } from './waitingProposal'

/**
 * The proposer takes back their own proposal while it still waits.
 * @throws ProposalError 404 when gone or someone else's, 409 once answered
 */
export function withdrawProposal(id: string, userId: number): void {
  const proposal = waitingProposal(id)
  if (proposal.proposedBy.userId !== userId) {
    throw new ProposalError(404, 'Proposal not found')
  }
  deleteProposal(id)
  proposalsChanged()
}
