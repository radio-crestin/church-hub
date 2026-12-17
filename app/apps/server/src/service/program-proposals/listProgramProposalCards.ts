import { canSeeProgramProposal } from './canSeeProgramProposal'
import { listProgramProposals } from './listProgramProposals'
import type { ProgramProposalCard } from './types'
import type { ProposalViewer } from '../proposals'

/**
 * The program proposals of these chat cards the viewer may see, without the
 * proposer's user id.
 */
export function listProgramProposalCards(
  ids: readonly string[],
  viewer: ProposalViewer,
): ProgramProposalCard[] {
  return listProgramProposals({ ids })
    .filter((proposal) => canSeeProgramProposal(proposal, viewer))
    .map(({ proposedBy: _proposedBy, ...card }) => card)
}
