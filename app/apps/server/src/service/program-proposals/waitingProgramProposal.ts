import { findProgramProposal } from './listProgramProposals'
import type { ProgramProposal } from './types'
import { ProposalError } from '../proposals'

/**
 * A program proposal still waiting for its answer.
 * @throws ProposalError 404 when gone, 409 once answered or withdrawn
 */
export function waitingProgramProposal(id: string): ProgramProposal {
  const proposal = findProgramProposal(id)
  if (!proposal) throw new ProposalError(404, 'Proposal not found')
  if (proposal.state !== 'waiting') {
    throw new ProposalError(409, `Proposal already ${proposal.state}`)
  }
  return proposal
}
