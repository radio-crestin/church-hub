import { applyKeyChange } from './applyKeyChange'
import { applyProgramChange } from './applyProgramChange'
import { parseText } from './createProgramProposal'
import { programProposalsChanged } from './programProposalsChanged'
import { type ProgramProposal, REJECT_REASON_MAX } from './types'
import { upsertProgramProposal } from './upsertProgramProposal'
import { waitingProgramProposal } from './waitingProgramProposal'
import { broadcastScheduleChanged } from '../../websocket'

export interface ProgramProposalDecider {
  userId: number | undefined
  name: string
}

/**
 * Approves a waiting proposal: its change is applied to the program (a key
 * to its song), then it is marked approved. Every page showing the program
 * reads it again; the proposer sees the outcome.
 * @throws ProposalError 404 when gone, 409 once answered or when stale
 */
export function approveProgramProposal(
  id: string,
  decider: ProgramProposalDecider,
): ProgramProposal {
  const proposal = waitingProgramProposal(id)
  if (proposal.change.kind === 'key') {
    applyKeyChange(proposal.change, decider.userId)
  } else {
    applyProgramChange(proposal.scheduleId, proposal.change)
  }
  broadcastScheduleChanged(proposal.scheduleId)
  return decide(proposal, 'approved', decider.name, null)
}

/**
 * Rejects a waiting proposal, with an optional reason the proposer reads;
 * the program stays as it is.
 * @throws ProposalError 400 for the reason, 404 when gone, 409 once answered
 */
export function rejectProgramProposal(
  id: string,
  decider: ProgramProposalDecider,
  reason: unknown,
): ProgramProposal {
  const text = parseText(reason, REJECT_REASON_MAX, 'reason')
  return decide(waitingProgramProposal(id), 'rejected', decider.name, text)
}

function decide(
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
  programProposalsChanged()
  return decided
}
