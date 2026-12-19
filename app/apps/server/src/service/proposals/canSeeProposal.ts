import { ANSWER, PROPOSE, VIEW } from './proposalPermissions'
import type { ProposalRecord } from './types'
import type { Permission } from '../users'

/** Who asks to see proposals: their user id (none for an app) and rights. */
export interface ProposalViewer {
  userId: number | undefined
  can: (permission: Permission) => boolean
}

/**
 * Whether a proposal is the viewer's to see: who answers sees everyone's,
 * who proposes only their own; a song's also needs `songs.view`, a
 * passage's `bible.view`.
 */
export function canSeeProposal(
  proposal: ProposalRecord,
  viewer: ProposalViewer,
): boolean {
  if (!viewer.can(VIEW[proposal.target.kind])) return false
  if (viewer.can(ANSWER)) return true
  return viewer.can(PROPOSE) && proposal.proposedBy.userId === viewer.userId
}
