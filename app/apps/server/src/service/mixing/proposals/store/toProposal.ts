import type { mixingProposals } from '../../../../db/schema'
import { mixerTag } from '../../mixers/consoleTag'
import type { MixerKind } from '../../mixers/types'
import type { MixValue } from '../../types'
import type { MixProposal, ProposalStatus } from '../types'

type Row = typeof mixingProposals.$inferSelect

/** A stored proposal, its mixer named as it is saved now. */
export function toProposal(row: Row): MixProposal {
  const kind = row.mixerKind as MixerKind
  return {
    id: row.id,
    agent: row.agent,
    sessionId: row.sessionId,
    reason: row.reason,
    evidence: row.evidence,
    target: mixerTag(kind, row.mixerId) ?? {
      kind,
      id: row.mixerId,
      name: null,
    },
    changes: JSON.parse(row.changes) as MixValue[],
    status: row.status as ProposalStatus,
    groupId: row.groupId,
    snapshotId: row.snapshotId,
    skipped: row.skipped,
    playbookId: row.playbookId,
    step: row.step,
    createdAt: row.createdAt.getTime(),
    decidedAt: row.decidedAt?.getTime() ?? null,
    decidedBy: row.decidedBy,
  }
}
