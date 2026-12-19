import { getDatabase } from '../../../../db'
import { mixingProposals } from '../../../../db/schema'
import type { MixProposal } from '../types'

/** Saves a proposal as given: a new one, or its decision. */
export function upsertProposal(proposal: MixProposal): void {
  const row = {
    agent: proposal.agent,
    sessionId: proposal.sessionId,
    reason: proposal.reason,
    evidence: proposal.evidence,
    mixerKind: proposal.target.kind,
    mixerId: proposal.target.id,
    changes: JSON.stringify(proposal.changes),
    status: proposal.status,
    groupId: proposal.groupId,
    snapshotId: proposal.snapshotId,
    skipped: proposal.skipped,
    playbookId: proposal.playbookId,
    step: proposal.step,
    createdAt: new Date(proposal.createdAt),
    decidedAt:
      proposal.decidedAt === null ? null : new Date(proposal.decidedAt),
    decidedBy: proposal.decidedBy,
  }
  getDatabase()
    .insert(mixingProposals)
    .values({ id: proposal.id, ...row })
    .onConflictDoUpdate({ target: mixingProposals.id, set: row })
    .run()
}
