import { PROGRAM_PROPOSAL_LIFETIME_MS, type ProgramProposal } from './types'
import { getRawDatabase } from '../../db'

interface ProgramProposalRow {
  id: string
  schedule_id: number
  schedule_title: string
  change: string
  note: string | null
  user_id: number
  user_name: string
  state: ProgramProposal['state']
  reason: string | null
  created_at: number
  decided_at: number | null
  decided_by: string | null
}

export interface ProgramProposalFilter {
  scheduleId?: number
  /** Only one person's. */
  proposedBy?: number
  state?: ProgramProposal['state']
  ids?: readonly string[]
}

/**
 * The program proposals of the last 30 days whose program is still there,
 * newest first (sent in the same millisecond: the later first), by
 * program, proposer, state or ids; never the withdrawn ones unless asked
 * by id.
 */
export function listProgramProposals(
  filter: ProgramProposalFilter = {},
  now = Date.now(),
): ProgramProposal[] {
  const where = ['p.created_at >= ?']
  const params: (string | number)[] = [now - PROGRAM_PROPOSAL_LIFETIME_MS]
  if (filter.scheduleId !== undefined) {
    where.push('p.schedule_id = ?')
    params.push(filter.scheduleId)
  }
  if (filter.proposedBy !== undefined) {
    where.push('p.user_id = ?')
    params.push(filter.proposedBy)
  }
  if (filter.state) {
    where.push('p.state = ?')
    params.push(filter.state)
  }
  if (filter.ids) {
    if (filter.ids.length === 0) return []
    where.push(`p.id IN (${filter.ids.map(() => '?').join(', ')})`)
    params.push(...filter.ids)
  } else if (!filter.state) {
    where.push("p.state != 'withdrawn'")
  }
  return getRawDatabase()
    .query<ProgramProposalRow, (string | number)[]>(
      `SELECT p.*, s.title AS schedule_title
         FROM program_proposals p JOIN schedules s ON s.id = p.schedule_id
        WHERE ${where.join(' AND ')}
        ORDER BY p.created_at DESC, p.rowid DESC`,
    )
    .all(...params)
    .map(toProposal)
}

/** One program proposal of the last 30 days, or null. */
export function findProgramProposal(id: string): ProgramProposal | null {
  return listProgramProposals({ ids: [id] })[0] ?? null
}

function toProposal(row: ProgramProposalRow): ProgramProposal {
  return {
    id: row.id,
    scheduleId: row.schedule_id,
    scheduleTitle: row.schedule_title,
    change: JSON.parse(row.change),
    note: row.note,
    proposedBy: { userId: row.user_id, name: row.user_name },
    state: row.state,
    reason: row.reason,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    decidedBy: row.decided_by,
  }
}
