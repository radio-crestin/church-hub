import {
  approveWaitingProgramProposal,
  type ProgramProposalDecider,
} from './approveWaitingProgramProposal'
import { listProgramProposals } from './listProgramProposals'
import { programProposalsChanged } from './programProposalsChanged'
import type { ProgramProposal } from './types'
import { broadcastScheduleChanged } from '../../websocket'
import { ProposalError } from '../proposals'

export interface ApproveAllResult {
  approved: ProgramProposal[]
  /** The ones the program changed under: still waiting, to answer alone. */
  stale: ProgramProposal[]
}

/**
 * Approves every change waiting on one program, oldest first, as if one by
 * one (a later one may build on an earlier one). A stale one stays waiting;
 * the pages hear once, at the end.
 */
export function approveAllProgramProposals(
  scheduleId: number,
  decider: ProgramProposalDecider,
): ApproveAllResult {
  const waiting = listProgramProposals({ scheduleId, state: 'waiting' })
  const result: ApproveAllResult = { approved: [], stale: [] }
  for (const proposal of waiting.reverse()) {
    try {
      result.approved.push(approveWaitingProgramProposal(proposal, decider))
    } catch (error) {
      if (!(error instanceof ProposalError) || error.status !== 409) throw error
      result.stale.push(proposal)
    }
  }
  if (result.approved.length > 0) {
    broadcastScheduleChanged(scheduleId)
    programProposalsChanged()
  }
  return result
}
