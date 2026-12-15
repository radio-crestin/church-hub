import { PROPOSAL_LIFETIME_MS, type ProposalRecord } from './types'
import { getRawDatabase } from '../../db'

interface ProposalRow {
  id: string
  target: string
  title: string
  detail: string | null
  note: string | null
  user_id: number
  user_name: string
  state: ProposalRecord['state']
  created_at: number
  decided_at: number | null
  decided_by: string | null
}

const COLUMNS = `id, target, title, detail, note, user_id, user_name, state,
  created_at, decided_at, decided_by`

/**
 * This service day's proposals, newest first: everyone's, or one person's;
 * never the withdrawn ones.
 */
export function listProposals(
  proposedBy: number | null,
  now = Date.now(),
): ProposalRecord[] {
  const since = now - PROPOSAL_LIFETIME_MS
  const rows =
    proposedBy === null
      ? getRawDatabase()
          .query<ProposalRow, [number]>(
            `SELECT ${COLUMNS} FROM proposals
             WHERE created_at >= ? AND state != 'withdrawn'
             ORDER BY created_at DESC`,
          )
          .all(since)
      : getRawDatabase()
          .query<ProposalRow, [number, number]>(
            `SELECT ${COLUMNS} FROM proposals
             WHERE created_at >= ? AND user_id = ? AND state != 'withdrawn'
             ORDER BY created_at DESC`,
          )
          .all(since, proposedBy)
  return rows.map(toRecord)
}

/** One proposal still in its service day, or null. */
export function findProposal(
  id: string,
  now = Date.now(),
): ProposalRecord | null {
  const row = getRawDatabase()
    .query<ProposalRow, [string, number]>(
      `SELECT ${COLUMNS} FROM proposals WHERE id = ? AND created_at >= ?`,
    )
    .get(id, now - PROPOSAL_LIFETIME_MS)
  return row ? toRecord(row) : null
}

/** The proposals of these ids still in their service day, withdrawn too. */
export function findProposals(
  ids: readonly string[],
  now = Date.now(),
): ProposalRecord[] {
  if (ids.length === 0) return []
  const marks = ids.map(() => '?').join(', ')
  return getRawDatabase()
    .query<ProposalRow, (string | number)[]>(
      `SELECT ${COLUMNS} FROM proposals
       WHERE id IN (${marks}) AND created_at >= ?`,
    )
    .all(...ids, now - PROPOSAL_LIFETIME_MS)
    .map(toRecord)
}

function toRecord(row: ProposalRow): ProposalRecord {
  return {
    id: row.id,
    target: JSON.parse(row.target),
    title: row.title,
    detail: row.detail,
    note: row.note,
    proposedBy: { userId: row.user_id, name: row.user_name },
    state: row.state,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    decidedBy: row.decided_by,
  }
}
