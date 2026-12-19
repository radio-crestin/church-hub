import {
  APPROVE,
  PROPOSE_CHANGE,
  VIEW_PROGRAMS,
} from './programProposalPermissions'
import type { ProgramProposal } from './types'
import type { ProposalViewer } from '../proposals'

/**
 * Whether a program proposal is the viewer's to see: who approves sees
 * everyone's, who proposes their own; both need `programs.view`.
 */
export function canSeeProgramProposal(
  proposal: ProgramProposal,
  viewer: ProposalViewer,
): boolean {
  if (!viewer.can(VIEW_PROGRAMS)) return false
  if (viewer.can(APPROVE)) return true
  return (
    viewer.can(PROPOSE_CHANGE) && proposal.proposedBy.userId === viewer.userId
  )
}
