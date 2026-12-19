import { upsertProposal } from './store/upsertProposal'
import type { MixProposal } from './types'
import { applyTracked } from '../changes/applyTracked'
import { resumeLocks } from '../changes/locks/resumeLocks'
import { mixValueKey } from '../changes/mixValueKey'
import { pingIfShown } from '../map/pingIfShown'

/**
 * Writes an approved proposal through its console's write path, as the
 * agent's change approved by the person: one change group, logged with its
 * mixer, undone as one in Changes. Applying is the person's choice for these
 * parameters, so it resumes any they hold by hand and isn't held to the
 * agent's pace (the other safety rules still apply). `snapshotId`: the backup taken just before.
 */
export async function applyPending(
  proposal: MixProposal,
  snapshotId: number,
  userId: number | null,
): Promise<MixProposal> {
  resumeLocks(proposal.changes.map((c) => mixValueKey(c.target, c.param)))
  const result = await applyTracked({
    changes: proposal.changes,
    source: 'ai',
    approved: true,
    reason: proposal.reason,
    userId,
    agent: proposal.agent,
    mixer: { kind: proposal.target.kind, id: proposal.target.id },
  })
  const applied: MixProposal = {
    ...proposal,
    status: 'applied',
    groupId: result.groupId,
    snapshotId,
    skipped: result.skipped.length,
    decidedAt: Date.now(),
    decidedBy: userId,
  }
  upsertProposal(applied)
  pingIfShown(applied.id)
  return applied
}
