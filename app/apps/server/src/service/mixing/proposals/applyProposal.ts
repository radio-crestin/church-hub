import { applyPending } from './applyPending'
import { inProposalTurn } from './proposalTurn'
import { refuseRecordingRouting } from './refuseRecordingRouting'
import { requireApplicable } from './requireApplicable'
import { requireSameModels } from './requireSameModels'
import { snapshotBeforeApply } from './snapshotBeforeApply'
import { readProposal } from './store/readProposal'
import type { MixProposal } from './types'
import type { Permission } from '../../users'
import { requireSetupPermission } from '../console/requireSetupPermission'
import { emitMixingEvent } from '../mixingEvents'

/**
 * A person applies one proposal: a console backup first (a console's), then
 * its values as one undoable change group. Their `permissions` decide a
 * setup change.
 */
export function applyProposal(
  id: string,
  userId: number | null,
  permissions: readonly Permission[],
): Promise<MixProposal> {
  return inProposalTurn(async () => {
    const proposal = readProposal(id)
    requireApplicable(proposal)
    requireSetupPermission(proposal.changes, permissions)
    refuseRecordingRouting(proposal.changes)
    requireSameModels(proposal.changes)
    const snapshotId =
      proposal.target.kind === 'virtual'
        ? null
        : await snapshotBeforeApply(
            `${proposal.agent ?? 'an agent'}'s proposal: ${proposal.reason}`,
          )
    const applied = await applyPending(proposal, snapshotId, userId)
    emitMixingEvent({ type: 'proposals' })
    return applied
  })
}
