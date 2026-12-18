import type { ProgramProposal } from './types'
import { upsertProgramProposal } from './upsertProgramProposal'

/** Stores a proposal's answer; the caller tells the pages. */
export function markProgramProposalDecided(
  proposal: ProgramProposal,
  state: 'approved' | 'rejected',
  decidedBy: string,
  reason: string | null,
): ProgramProposal {
  const decided: ProgramProposal = {
    ...proposal,
    state,
    reason,
    decidedAt: Date.now(),
    decidedBy,
  }
  upsertProgramProposal(decided)
  return decided
}
