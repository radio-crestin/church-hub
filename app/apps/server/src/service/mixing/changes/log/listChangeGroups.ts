import { count, desc, eq, max, min, sql } from 'drizzle-orm'

import { type ChangeFilter, changeCondition } from './changeFilter'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import type { ChangeSource } from '../types'

/** One change set of the log: an agent's run, a restore, a drag, a desk move. */
export interface ChangeGroup {
  groupId: string
  source: ChangeSource
  /** The agent that made it over MCP; null for people, automation and the desk. */
  agent: string | null
  reason: string | null
  /** How many changes it holds, and how many of them were written. */
  changes: number
  applied: number
  /** Unix ms of its first and last change. */
  from: number
  to: number
}

/**
 * The log's change sets, newest first, within the filter: one agent's
 * session is its sets (`agents`). AI Mixing: osc_list_sessions, mapped onto
 * the one change log.
 */
export function listChangeGroups(
  filter: ChangeFilter,
  limit: number,
): ChangeGroup[] {
  const rows = getDatabase()
    .select({
      groupId: mixingChanges.groupId,
      source: min(mixingChanges.source),
      agent: max(mixingChanges.agentName),
      reason: max(mixingChanges.reason),
      changes: count(),
      applied: sql<number>`sum(${eq(mixingChanges.status, 'applied')})`,
      from: min(mixingChanges.createdAt),
      to: max(mixingChanges.createdAt),
      last: max(mixingChanges.id),
    })
    .from(mixingChanges)
    .where(changeCondition(filter))
    .groupBy(mixingChanges.groupId)
    .orderBy(desc(max(mixingChanges.id)))
    .limit(limit)
    .all()
  return rows.map((row) => ({
    groupId: row.groupId,
    source: row.source as ChangeSource,
    agent: row.agent,
    reason: row.reason,
    changes: row.changes,
    applied: Number(row.applied ?? 0),
    from: (row.from as Date).getTime(),
    to: (row.to as Date).getTime(),
  }))
}
