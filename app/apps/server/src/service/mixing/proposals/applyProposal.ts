import { applyPending } from './applyPending'
import { inProposalTurn } from './proposalTurn'
import { refuseRecordingRouting } from './refuseRecordingRouting'
import { requireApplicable } from './requireApplicable'
import { snapshotBeforeApply } from './snapshotBeforeApply'
import { readProposal } from './store/readProposal'
import type { MixProposal } from './types'
import { emitMixingEvent } from '../mixingEvents'

/** A person applies one proposal: a console backup first, then its values as one undoable change group. */
export function applyProposal(
  id: string,
  userId: number | null,
): Promise<MixProposal> {
  return inProposalTurn(async () => {
    const proposal = readProposal(id)
    requireApplicable(proposal)
    refuseRecordingRouting(proposal.changes)
    const snapshotId = await snapshotBeforeApply(
      `${proposal.agent ?? 'an agent'}'s proposal: ${proposal.reason}`,
    )
    const applied = await applyPending(proposal, snapshotId, userId)
    emitMixingEvent({ type: 'proposals' })
    return applied
  })
}
