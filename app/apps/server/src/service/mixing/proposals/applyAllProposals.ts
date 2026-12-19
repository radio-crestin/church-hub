import { applyPending } from './applyPending'
import { inProposalTurn } from './proposalTurn'
import { refuseRecordingRouting } from './refuseRecordingRouting'
import { requireApplicable } from './requireApplicable'
import { requireSetupPermission } from './requireSetupPermission'
import { snapshotBeforeApply } from './snapshotBeforeApply'
import { listProposals } from './store/listProposals'
import type { MixProposal } from './types'
import type { Permission } from '../../users'
import { emitMixingEvent } from '../mixingEvents'

export interface ApplyAllResult {
  applied: MixProposal[]
  /** Those left pending, and why (for the virtual mixer, another console, routing in use, a setup change without mixing.setup). */
  left: { id: string; reason: string }[]
}

const refusal = (
  proposal: MixProposal,
  permissions: readonly Permission[],
): string | null => {
  try {
    requireApplicable(proposal)
    requireSetupPermission(proposal.changes, permissions)
    refuseRecordingRouting(proposal.changes)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/**
 * A person applies every pending proposal that can be applied now, oldest
 * first: one console backup before them all, then each as its own change
 * group, so each can still be undone on its own in Changes. Those that
 * can't (the virtual mixer, another console, a setup change the person
 * may not make) stay pending, with why.
 */
export function applyAllProposals(
  userId: number | null,
  permissions: readonly Permission[],
): Promise<ApplyAllResult> {
  return inProposalTurn(async () => {
    const pending = listProposals().filter((p) => p.status === 'pending')
    const left: ApplyAllResult['left'] = []
    const ready = pending.filter((proposal) => {
      const reason = refusal(proposal, permissions)
      if (reason) left.push({ id: proposal.id, reason })
      return reason === null
    })
    const applied: MixProposal[] = []
    if (ready.length > 0) {
      const snapshotId = await snapshotBeforeApply(
        `applying ${ready.length} proposals`,
      )
      for (const proposal of ready) {
        applied.push(await applyPending(proposal, snapshotId, userId))
      }
      emitMixingEvent({ type: 'proposals' })
    }
    return { applied, left }
  })
}
