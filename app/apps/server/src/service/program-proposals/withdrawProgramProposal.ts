import { programProposalsChanged } from './programProposalsChanged'
import { upsertProgramProposal } from './upsertProgramProposal'
import { waitingProgramProposal } from './waitingProgramProposal'
import { ProposalError } from '../proposals'

/**
 * The proposer takes back their own proposal while it waits.
 * @throws ProposalError 404 when gone or someone else's, 409 once answered
 */
export function withdrawProgramProposal(id: string, userId: number): void {
  const proposal = waitingProgramProposal(id)
  if (proposal.proposedBy.userId !== userId) {
    throw new ProposalError(404, 'Proposal not found')
  }
  upsertProgramProposal({
    ...proposal,
    state: 'withdrawn',
    decidedAt: Date.now(),
    decidedBy: proposal.proposedBy.name,
  })
  programProposalsChanged()
}
