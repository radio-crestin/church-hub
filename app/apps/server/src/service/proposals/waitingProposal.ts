import { findProposal } from './listProposals'
import { ProposalError } from './ProposalError'
import type { ProposalRecord } from './types'

/**
 * The proposal, still waiting for an answer.
 * @throws ProposalError 404 when gone, 409 once answered
 */
export function waitingProposal(id: string): ProposalRecord {
  const proposal = findProposal(id)
  if (!proposal) throw new ProposalError(404, 'Proposal not found')
  if (proposal.state !== 'waiting') {
    throw new ProposalError(409, `The proposal was already ${proposal.state}`)
  }
  return proposal
}
