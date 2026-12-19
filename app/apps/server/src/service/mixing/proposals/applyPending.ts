import { upsertProposal } from './store/upsertProposal'
import type { MixProposal } from './types'
import { applyTracked } from '../changes/applyTracked'
import { resumeLocks } from '../changes/locks/resumeLocks'
import { mixValueKey } from '../changes/mixValueKey'
import type { TrackedResult } from '../changes/types'
import { applyHostFxTracked } from '../hostfx/changes/applyHostFxTracked'
import { isHostFxValue } from '../hostfx/changes/isHostFxValue'
import { pingIfShown } from '../map/pingIfShown'

/** Writes the proposal's values through its mixer's own tracked path, as one change group. */
function writeProposal(
  proposal: MixProposal,
  userId: number | null,
): Promise<TrackedResult> {
  const writer = {
    source: 'ai' as const,
    reason: proposal.reason,
    userId,
    agent: proposal.agent,
  }
  const hostFx = proposal.changes.filter(isHostFxValue)
  if (proposal.target.kind === 'virtual') {
    return applyHostFxTracked({ ...writer, changes: hostFx })
  }
  resumeLocks(proposal.changes.map((c) => mixValueKey(c.target, c.param)))
  return applyTracked({
    ...writer,
    changes: proposal.changes,
    approved: true,
    mixer: { kind: proposal.target.kind, id: proposal.target.id },
  })
}

/**
 * Writes an approved proposal through its mixer's write path, as the
 * agent's change approved by the person: one change group, logged with its
 * mixer, undone as one in Changes. On a console, applying is the person's
 * choice for these parameters, so it resumes any they hold by hand and isn't
 * held to the agent's pace (the other safety rules still apply); the virtual
 * mixer's Host FX values go through applyHostFxTracked. `snapshotId`: the
 * console backup taken just before (none for the virtual mixer).
 */
export async function applyPending(
  proposal: MixProposal,
  snapshotId: number | null,
  userId: number | null,
): Promise<MixProposal> {
  const result = await writeProposal(proposal, userId)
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
