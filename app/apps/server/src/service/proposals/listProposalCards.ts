import { canSeeProposal, type ProposalViewer } from './canSeeProposal'
import { findProposals } from './listProposals'
import type { ProposalCard } from './types'

/**
 * The proposals of these chat cards the viewer may see, with only what a
 * card shows: never the proposer's user id.
 */
export function listProposalCards(
  ids: readonly string[],
  viewer: ProposalViewer,
): ProposalCard[] {
  return findProposals(ids)
    .filter((proposal) => canSeeProposal(proposal, viewer))
    .map(({ proposedBy: _proposedBy, decidedAt: _decidedAt, ...card }) => card)
}
