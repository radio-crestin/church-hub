import {
  approveWaitingProgramProposal,
  type ProgramProposalDecider,
} from './approveWaitingProgramProposal'
import { parseText } from './createProgramProposal'
import { markProgramProposalDecided } from './markProgramProposalDecided'
import { programProposalsChanged } from './programProposalsChanged'
import { type ProgramProposal, REJECT_REASON_MAX } from './types'
import { waitingProgramProposal } from './waitingProgramProposal'
import { broadcastScheduleChanged } from '../../websocket'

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
  const decided = approveWaitingProgramProposal(
    waitingProgramProposal(id),
    decider,
  )
  broadcastScheduleChanged(decided.scheduleId)
  programProposalsChanged()
  return decided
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
  const decided = markProgramProposalDecided(
    waitingProgramProposal(id),
    'rejected',
    decider.name,
    text,
  )
  programProposalsChanged()
  return decided
}
