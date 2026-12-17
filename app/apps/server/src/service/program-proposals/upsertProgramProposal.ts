import type { ProgramProposal } from './types'
import { getRawDatabase } from '../../db'

/** Stores a new program proposal, or the answer to one. */
export function upsertProgramProposal(proposal: ProgramProposal): void {
  getRawDatabase()
    .query(
      `INSERT INTO program_proposals (id, schedule_id, change, note, user_id,
         user_name, state, reason, created_at, decided_at, decided_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET state = excluded.state,
         reason = excluded.reason, decided_at = excluded.decided_at,
         decided_by = excluded.decided_by`,
    )
    .run(
      proposal.id,
      proposal.scheduleId,
      JSON.stringify(proposal.change),
      proposal.note,
      proposal.proposedBy.userId,
      proposal.proposedBy.name,
      proposal.state,
      proposal.reason,
      proposal.createdAt,
      proposal.decidedAt,
      proposal.decidedBy,
    )
}
