import { applyKeyChange } from './applyKeyChange'
import { applyProgramChange } from './applyProgramChange'
import { markProgramProposalDecided } from './markProgramProposalDecided'
import type { ProgramProposal } from './types'

export interface ProgramProposalDecider {
  userId: number | undefined
  name: string
}

/**
 * Applies a waiting proposal's change to its program (a key to its song)
 * and marks it approved; the caller tells the pages.
 * @throws ProposalError 404 for a deleted program, 409 for a stale change
 */
export function approveWaitingProgramProposal(
  proposal: ProgramProposal,
  decider: ProgramProposalDecider,
): ProgramProposal {
  if (proposal.change.kind === 'key') {
    applyKeyChange(proposal.change, decider.userId)
  } else {
    applyProgramChange(proposal.scheduleId, proposal.change)
  }
  return markProgramProposalDecided(proposal, 'approved', decider.name, null)
}
