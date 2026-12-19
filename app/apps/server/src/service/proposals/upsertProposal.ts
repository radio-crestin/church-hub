import type { ProposalRecord } from './types'
import { getRawDatabase } from '../../db'

/** Stores a new proposal, or the answer to one (its state, when and who). */
export function upsertProposal(proposal: ProposalRecord): void {
  getRawDatabase()
    .query(
      `INSERT INTO proposals (id, target, title, detail, note, user_id,
         user_name, state, created_at, decided_at, decided_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET state = excluded.state,
         decided_at = excluded.decided_at, decided_by = excluded.decided_by`,
    )
    .run(
      proposal.id,
      JSON.stringify(proposal.target),
      proposal.title,
      proposal.detail,
      proposal.note,
      proposal.proposedBy.userId,
      proposal.proposedBy.name,
      proposal.state,
      proposal.createdAt,
      proposal.decidedAt,
      proposal.decidedBy,
    )
}
